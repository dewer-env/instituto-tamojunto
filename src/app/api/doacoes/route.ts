import {
  IS_SANDBOX,
  criarAssinaturaPix,
  criarCheckoutCartao,
  criarCobrancaPix,
  obterOuCriarCliente,
  respostaDeErro,
} from "@/lib/asaas";
import {
  FREQUENCIAS,
  METODOS,
  VALOR_MAXIMO,
  VALOR_MINIMO,
  cpfValido,
  emailValido,
  getCausa,
  parseValor,
  somenteDigitos,
  TEXTO_CONSENTIMENTO,
  type Frequencia,
  type Metodo,
} from "@/lib/doacao";
import { gerarPixDoacao, provedorAtivo, registrarNaPlanilha } from "@/lib/provisorio";

/**
 * POST /api/doacoes
 *
 * | frequência | método | fluxo                                                      |
 * | ---------- | ------ | ---------------------------------------------------------- |
 * | única      | pix    | cobrança avulsa → QR Code no site                          |
 * | mensal     | pix    | assinatura → QR Code no site (oferece Pix Automático)      |
 * | única      | cartão | Checkout Asaas (avulso) → redireciona                      |
 * | mensal     | cartão | Checkout Asaas (recorrente) → redireciona                  |
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return erro("Requisição inválida.", 400);
  }

  const causa = getCausa(String(body.causa ?? ""));
  const frequencia = String(body.frequencia) as Frequencia;
  const metodo = String(body.metodo) as Metodo;
  const valor = Math.round(parseValor(body.valor ?? "") * 100) / 100;

  if (!causa) return erro("Causa inválida.", 400);
  if (!FREQUENCIAS.includes(frequencia)) return erro("Frequência inválida.", 400);
  if (!METODOS.includes(metodo)) return erro("Forma de pagamento inválida.", 400);
  if (!Number.isFinite(valor) || valor < VALOR_MINIMO || valor > VALOR_MAXIMO) {
    return erro(`O valor deve ser entre R$ ${VALOR_MINIMO} e R$ ${VALOR_MAXIMO}.`, 400);
  }

  const mensal = frequencia === "mensal";

  // Fase provisória (conta Santander): Pix estático + registro na planilha.
  if (provedorAtivo() === "santander") {
    return doacaoProvisoria(body, { causa: causa.slug, frequencia, metodo, valor });
  }

  const nome = mensal ? `Doação mensal — ${causa.nome}` : `Doação — ${causa.nome}`;
  // externalReference: aparece no painel do Asaas e nos webhooks.
  const referencia = `${causa.slug}:${frequencia}`;

  try {
    // Cartão: o Asaas coleta dados do doador e do cartão na página dele.
    if (metodo === "cartao") {
      const base = urlBase(request);
      const url = await criarCheckoutCartao({
        mensal,
        valor,
        // O Checkout aceita no máximo 30 caracteres no nome do item;
        // a causa vai na descrição.
        nome: mensal ? "Doação mensal" : "Doação",
        descricao: `Instituto Tamo Junto — ${causa.nome}`,
        referencia,
        urlRetorno: {
          sucesso: `${base}/doacao/obrigado?frequencia=${frequencia}`,
          cancelado: `${base}/#doe`,
        },
      });
      return Response.json({ tipo: "redirecionar", url });
    }

    // Pix: precisamos do doador para emitir a cobrança.
    const doador = {
      nome: String(body.nome ?? "").trim(),
      email: String(body.email ?? "").trim().toLowerCase(),
      cpf: somenteDigitos(String(body.cpf ?? "")),
    };
    if (doador.nome.length < 3 || doador.nome.length > 100) {
      return erro("Informe seu nome completo.", 400);
    }
    if (!emailValido(doador.email)) return erro("Informe um e-mail válido.", 400);
    if (!cpfValido(doador.cpf)) return erro("Informe um CPF válido.", 400);

    const clienteId = await obterOuCriarCliente(doador);
    const dados = { clienteId, valor, descricao: nome, referencia };
    const cobranca = mensal
      ? await criarAssinaturaPix(dados)
      : await criarCobrancaPix(dados);

    return Response.json({ tipo: "pix", frequencia, sandbox: IS_SANDBOX, ...cobranca });
  } catch (e) {
    return respostaDeErro(e);
  }
}

function erro(mensagem: string, status: number) {
  return Response.json({ erro: mensagem }, { status });
}

/**
 * Fase provisória: só Pix. A doação única não pede dados pessoais; a mensal
 * pede nome, e-mail e consentimento, para o instituto avisar o doador quando
 * a doação automática (Asaas) estiver disponível.
 */
async function doacaoProvisoria(
  body: Record<string, unknown>,
  base: { causa: string; frequencia: Frequencia; metodo: Metodo; valor: number },
) {
  if (base.metodo !== "pix") {
    return erro("No momento, as doações são recebidas apenas por Pix.", 400);
  }

  const mensal = base.frequencia === "mensal";
  let doador: { nome?: string; email?: string; whatsapp?: string } = {};

  if (mensal) {
    const nome = String(body.nome ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const whatsapp = somenteDigitos(String(body.whatsapp ?? ""));

    if (nome.length < 3 || nome.length > 100) return erro("Informe seu nome completo.", 400);
    if (!emailValido(email)) return erro("Informe um e-mail válido.", 400);
    if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 13)) {
      return erro("Informe um WhatsApp válido, com DDD.", 400);
    }
    if (body.consentimento !== true) {
      return erro("Para a doação mensal, precisamos da sua autorização de contato.", 400);
    }
    doador = { nome, email, whatsapp: whatsapp || undefined };
  }

  try {
    const pix = await gerarPixDoacao({ valor: base.valor, mensal });
    await registrarNaPlanilha({
      txid: pix.txid,
      frequencia: base.frequencia,
      causa: base.causa,
      valor: base.valor,
      ...doador,
      consentimento: mensal ? TEXTO_CONSENTIMENTO : undefined,
    });

    return Response.json({
      tipo: "pix-estatico",
      frequencia: base.frequencia,
      valor: base.valor,
      id: pix.txid,
      qrCodeBase64: pix.qrCodeBase64,
      copiaECola: pix.copiaECola,
      sandbox: false,
    });
  } catch (e) {
    console.error("[doacao provisoria]", e);
    return erro("Não foi possível gerar o Pix agora. Tente novamente.", 500);
  }
}

/**
 * URL pública do site para o Asaas devolver o doador após o checkout.
 * Em produção, defina SITE_URL. O Asaas recusa "localhost" (exige um host
 * com ponto), então em desenvolvimento trocamos por 127.0.0.1.
 */
function urlBase(request: Request): string {
  const url = new URL(process.env.SITE_URL ?? new URL(request.url).origin);
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  return url.origin;
}
