import { consultarStatus, idPagamentoValido, respostaDeErro } from "@/lib/asaas";
import { STATUS_PAGO } from "@/lib/doacao";

// GET /api/doacoes/:id — status da cobrança (usado pelo polling do modal).
export async function GET(_req: Request, ctx: RouteContext<"/api/doacoes/[id]">) {
  const { id } = await ctx.params;
  if (!idPagamentoValido(id)) {
    return Response.json({ erro: "Pagamento inválido." }, { status: 400 });
  }

  try {
    const status = await consultarStatus(id);
    return Response.json({ status, pago: STATUS_PAGO.includes(status) });
  } catch (e) {
    return respostaDeErro(e);
  }
}
