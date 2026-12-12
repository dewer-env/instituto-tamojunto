import {
  IS_SANDBOX,
  idPagamentoValido,
  respostaDeErro,
  simularPagamento,
} from "@/lib/asaas";

// POST /api/doacoes/:id/simular — confirma o Pix no sandbox (não existe em produção).
export async function POST(_req: Request, ctx: RouteContext<"/api/doacoes/[id]/simular">) {
  if (!IS_SANDBOX) {
    return Response.json({ erro: "Não encontrado." }, { status: 404 });
  }

  const { id } = await ctx.params;
  if (!idPagamentoValido(id)) {
    return Response.json({ erro: "Pagamento inválido." }, { status: 400 });
  }

  try {
    await simularPagamento(id);
    return Response.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}
