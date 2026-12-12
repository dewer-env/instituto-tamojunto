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
  type Frequencia,
  type Metodo,
} from "@/lib/doacao";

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
 * URL pública do site para o Asaas devolver o doador após o checkout.
 * Em produção, defina SITE_URL. O Asaas recusa "localhost" (exige um host
 * com ponto), então em desenvolvimento trocamos por 127.0.0.1.
 */
function urlBase(request: Request): string {
  const url = new URL(process.env.SITE_URL ?? new URL(request.url).origin);
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  return url.origin;
}
