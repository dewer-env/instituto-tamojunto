import {
  IS_SANDBOX,
  idPagamentoValido,
  respostaDeErro,
  simularPagamento,
} from "@/lib/asaas";
import { provedorAtivo } from "@/lib/provisorio";

// POST /api/doacoes/:id/simular — confirma o Pix no sandbox do Asaas.
// Só existe com PAGAMENTO_PROVEDOR=asaas apontando para o sandbox; na fase
// provisória (Santander) e no Asaas de produção a rota responde 404.
export async function POST(_req: Request, ctx: RouteContext<"/api/doacoes/[id]/simular">) {
  if (provedorAtivo() !== "asaas" || !IS_SANDBOX) {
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
