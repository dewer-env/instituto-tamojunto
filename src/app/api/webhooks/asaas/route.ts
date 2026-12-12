import { timingSafeEqual } from "node:crypto";

/**
 * POST /api/webhooks/asaas — eventos enviados pelo Asaas.
 *
 * É a fonte oficial de verdade: o retorno do checkout e o polling do modal só
 * servem para a tela. Configurar em Asaas → Integrações → Webhooks, apontando
 * para https://<site>/api/webhooks/asaas com o mesmo token de ASAAS_WEBHOOK_TOKEN.
 *
 * A entrega é "at least once": o mesmo evento pode chegar mais de uma vez.
 * Quando os e-mails forem ligados, guardar `evento.id` para não enviar em dobro.
 */

type EventoAsaas = {
  id: string;
  event: string;
  payment?: {
    id: string;
    value: number;
    customer: string;
    subscription?: string;
    externalReference?: string;
    billingType: string;
  };
  subscription?: { id: string; customer: string; value: number };
};

const CONFIRMADO = ["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"];
const FALHOU = [
  "PAYMENT_OVERDUE",
  "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED",
  "PAYMENT_REPROVED_BY_RISK_ANALYSIS",
  "PIX_AUTOMATIC_RECURRING_PAYMENT_INSTRUCTION_REFUSED",
];
const CANCELADO = [
  "SUBSCRIPTION_DELETED",
  "SUBSCRIPTION_INACTIVATED",
  "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED",
];

export async function POST(request: Request) {
  if (!tokenValido(request.headers.get("asaas-access-token"))) {
    return new Response("Não autorizado", { status: 401 });
  }

  const evento = (await request.json().catch(() => null)) as EventoAsaas | null;
  if (!evento?.event) return new Response("Payload inválido", { status: 400 });

  const resumo = {
    evento: evento.event,
    pagamento: evento.payment?.id,
    assinatura: evento.payment?.subscription ?? evento.subscription?.id,
    valor: evento.payment?.value ?? evento.subscription?.value,
    referencia: evento.payment?.externalReference,
  };

  if (CONFIRMADO.includes(evento.event)) {
    // TODO: e-mail de confirmação / recibo ao doador.
    console.info("[webhook] doação confirmada", resumo);
  } else if (FALHOU.includes(evento.event)) {
    // TODO: e-mail de falha na cobrança, com link para atualizar o pagamento.
    console.warn("[webhook] cobrança falhou", resumo);
  } else if (CANCELADO.includes(evento.event)) {
    // TODO: e-mail de cancelamento + aviso à equipe.
    console.warn("[webhook] doação recorrente cancelada", resumo);
  } else {
    console.info("[webhook] evento ignorado", resumo);
  }

  // Responder 200 rápido: o Asaas pausa a fila do webhook após falhas seguidas.
  return Response.json({ recebido: true });
}

function tokenValido(recebido: string | null): boolean {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!esperado || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}
