import "server-only";

// Cliente mínimo da API do Asaas (https://docs.asaas.com).
// Roda só no servidor: a chave nunca chega ao navegador.

const API_URL = process.env.ASAAS_API_URL ?? "https://api-sandbox.asaas.com/v3";

export const IS_SANDBOX = API_URL.includes("sandbox");

export class AsaasError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function asaas<T>(path: string, init: RequestInit = {}): Promise<T> {
  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) throw new AsaasError("ASAAS_API_KEY não configurada", 500);

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "instituto-tamojunto",
      access_token: apiKey,
      ...init.headers,
    },
    cache: "no-store",
  });

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const descricao =
      body?.errors?.[0]?.description ?? `Erro ${res.status} no Asaas`;
    throw new AsaasError(descricao, res.status);
  }
  return body as T;
}

type Customer = { id: string };
type Payment = { id: string; status: string; value: number; invoiceUrl: string };
type Subscription = { id: string };
type PixQrCode = { encodedImage: string; payload: string; expirationDate: string };
type Checkout = { id: string; link: string };

export type CobrancaPix = {
  id: string;
  valor: number;
  invoiceUrl: string;
  qrCodeBase64: string;
  copiaECola: string;
};

/* ------------------------------------------------------------------ */
/* Datas no fuso de Brasília                                           */
/* ------------------------------------------------------------------ */

const FUSO = "America/Sao_Paulo";

/** YYYY-MM-DD, deslocado em `dias` a partir de hoje. */
function dataBrasilia(dias = 0): string {
  const data = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(data);
}

/** YYYY-MM-DD HH:mm:ss (formato exigido pelo Checkout). */
function agoraBrasilia(): string {
  return new Date().toLocaleString("sv-SE", { timeZone: FUSO });
}

/* ------------------------------------------------------------------ */
/* Clientes                                                            */
/* ------------------------------------------------------------------ */

/** Reaproveita o cliente pelo CPF para não duplicar cadastros no Asaas. */
export async function obterOuCriarCliente(dados: {
  nome: string;
  email: string;
  cpf: string;
}): Promise<string> {
  const existente = await asaas<{ data: Customer[] }>(
    `/customers?cpfCnpj=${dados.cpf}&limit=1`,
  );
  if (existente.data[0]) return existente.data[0].id;

  // Notificações do Asaas ficam ativas: se o doador mensal não autorizar o
  // Pix Automático, é por elas que ele recebe as cobranças dos meses seguintes.
  const novo = await asaas<Customer>("/customers", {
    method: "POST",
    body: JSON.stringify({
      name: dados.nome,
      email: dados.email,
      cpfCnpj: dados.cpf,
    }),
  });
  return novo.id;
}

/* ------------------------------------------------------------------ */
/* Pix — o doador paga sem sair do site                                */
/* ------------------------------------------------------------------ */

async function qrCodeDaCobranca(pagamento: Payment): Promise<CobrancaPix> {
  const pix = await asaas<PixQrCode>(`/payments/${pagamento.id}/pixQrCode`);
  return {
    id: pagamento.id,
    valor: pagamento.value,
    invoiceUrl: pagamento.invoiceUrl,
    qrCodeBase64: pix.encodedImage,
    copiaECola: pix.payload,
  };
}

/** Doação única via Pix: uma cobrança avulsa com vencimento amanhã. */
export async function criarCobrancaPix(dados: {
  clienteId: string;
  valor: number;
  descricao: string;
  referencia: string;
}): Promise<CobrancaPix> {
  const pagamento = await asaas<Payment>("/payments", {
    method: "POST",
    body: JSON.stringify({
      customer: dados.clienteId,
      billingType: "PIX",
      value: dados.valor,
      dueDate: dataBrasilia(1),
      description: dados.descricao,
      externalReference: dados.referencia,
    }),
  });
  return qrCodeDaCobranca(pagamento);
}

/**
 * Doação mensal via Pix: cria uma assinatura e devolve o QR da 1ª cobrança.
 * Em contas elegíveis, esse QR é "composto": ao pagar, o banco do doador
 * oferece ativar o Pix Automático e os meses seguintes são debitados sozinhos.
 * https://docs.asaas.com/docs/oferta-automática-de-pix-automático-em-assinaturas-via-api
 */
export async function criarAssinaturaPix(dados: {
  clienteId: string;
  valor: number;
  descricao: string;
  referencia: string;
}): Promise<CobrancaPix & { assinaturaId: string }> {
  const assinatura = await asaas<Subscription>("/subscriptions", {
    method: "POST",
    body: JSON.stringify({
      customer: dados.clienteId,
      billingType: "PIX",
      cycle: "MONTHLY",
      value: dados.valor,
      nextDueDate: dataBrasilia(0),
      description: dados.descricao,
      externalReference: dados.referencia,
    }),
  });

  const { data } = await asaas<{ data: Payment[] }>(
    `/subscriptions/${assinatura.id}/payments`,
  );
  const primeira = data[0];
  if (!primeira) throw new AsaasError("Assinatura criada sem cobrança inicial", 502);

  return { ...(await qrCodeDaCobranca(primeira)), assinaturaId: assinatura.id };
}

/* ------------------------------------------------------------------ */
/* Cartão — Checkout hospedado pelo Asaas                              */
/* O cartão é digitado na página do Asaas e nunca passa pelo servidor. */
/* ------------------------------------------------------------------ */

export async function criarCheckoutCartao(dados: {
  mensal: boolean;
  valor: number;
  nome: string;
  descricao: string;
  referencia: string;
  urlRetorno: { sucesso: string; cancelado: string };
}): Promise<string> {
  const checkout = await asaas<Checkout>("/checkouts", {
    method: "POST",
    body: JSON.stringify({
      billingTypes: ["CREDIT_CARD"],
      chargeTypes: [dados.mensal ? "RECURRENT" : "DETACHED"],
      minutesToExpire: 60,
      externalReference: dados.referencia,
      callback: {
        successUrl: dados.urlRetorno.sucesso,
        cancelUrl: dados.urlRetorno.cancelado,
        expiredUrl: dados.urlRetorno.cancelado,
      },
      items: [
        {
          name: dados.nome,
          description: dados.descricao,
          quantity: 1,
          value: dados.valor,
        },
      ],
      ...(dados.mensal && {
        subscription: { cycle: "MONTHLY", nextDueDate: agoraBrasilia() },
      }),
    }),
  });
  return checkout.link;
}

/* ------------------------------------------------------------------ */
/* Status e sandbox                                                    */
/* ------------------------------------------------------------------ */

export async function consultarStatus(pagamentoId: string): Promise<string> {
  const { status } = await asaas<{ status: string }>(
    `/payments/${pagamentoId}/status`,
  );
  return status;
}

/** Só existe no sandbox: simula o pagamento do Pix. */
export async function simularPagamento(pagamentoId: string): Promise<void> {
  if (!IS_SANDBOX) throw new AsaasError("Disponível apenas no sandbox", 404);
  await asaas(`/sandbox/payment/${pagamentoId}/confirm`, { method: "POST" });
}

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

/** Converte um erro do Asaas em resposta HTTP para o navegador. */
export function respostaDeErro(e: unknown): Response {
  console.error("[asaas]", e);
  // Erros 400 do Asaas têm mensagem útil para o doador (ex.: CPF recusado).
  if (e instanceof AsaasError && e.status === 400) {
    return Response.json({ erro: e.message }, { status: 400 });
  }
  return Response.json(
    { erro: "Não foi possível processar a doação agora. Tente novamente." },
    { status: 502 },
  );
}

export function idPagamentoValido(id: string): boolean {
  return /^pay_[A-Za-z0-9_]+$/.test(id);
}
