import "server-only";
import QRCode from "qrcode";
import type { Provedor } from "./doacao";
import { gerarPixCopiaECola, gerarTxid } from "./pix-estatico";

// Fase provisória: Pix estático direto para a conta do instituto (Santander),
// enquanto a conta Asaas não é aprovada. Sem confirmação automática: a equipe
// confere o extrato e usa a planilha para ligar cada Pix (pelo txid) ao doador.

export function provedorAtivo(): Provedor {
  return process.env.PAGAMENTO_PROVEDOR === "asaas" ? "asaas" : "santander";
}

function configPix() {
  const chave = process.env.PIX_CHAVE;
  if (!chave) throw new Error("PIX_CHAVE não configurada");
  return {
    chave,
    nome: process.env.PIX_NOME ?? "Instituto Tamo Junto",
    cidade: process.env.PIX_CIDADE ?? "Passo de Camaragibe",
  };
}

export async function gerarPixDoacao(dados: { valor: number; mensal: boolean }) {
  const { chave, nome, cidade } = configPix();
  const txid = gerarTxid();
  const copiaECola = gerarPixCopiaECola({
    chave,
    nome,
    cidade,
    valor: dados.valor,
    txid,
    info: dados.mensal ? "Doacao mensal" : "Doacao",
  });
  const dataUrl = await QRCode.toDataURL(copiaECola, { margin: 1, width: 440 });

  return {
    txid,
    copiaECola,
    qrCodeBase64: dataUrl.replace(/^data:image\/png;base64,/, ""),
    chavePix: chave,
  };
}

/* ------------------------------------------------------------------ */
/* Registro na planilha do instituto (Google Sheets via Apps Script)  */
/* Ver docs/planilha-doacoes.md para configurar.                       */
/* ------------------------------------------------------------------ */

export type RegistroDoacao = {
  txid: string;
  frequencia: "mensal" | "unica";
  causa: string;
  valor: number;
  nome?: string;
  email?: string;
  whatsapp?: string;
  consentimento?: string; // texto exato aceito pelo doador
};

export async function registrarNaPlanilha(registro: RegistroDoacao): Promise<boolean> {
  const url = process.env.PLANILHA_WEBHOOK_URL;
  const token = process.env.PLANILHA_TOKEN;

  if (!url || !token) {
    // Desenvolvimento sem planilha: só registra no log do servidor.
    console.info("[planilha] (não configurada) registro:", registro);
    return false;
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ...registro, data: new Date().toISOString() }),
      redirect: "follow", // o Apps Script responde com um redirecionamento
      cache: "no-store",
    });
    const corpo = await res.json().catch(() => null);
    if (!res.ok || !corpo?.ok) throw new Error(`Planilha respondeu ${res.status}`);
    return true;
  } catch (e) {
    // Não bloqueia a doação: o Pix ainda pode ser pago. Fica no log para recuperar.
    console.error("[planilha] falha ao registrar", registro, e);
    return false;
  }
}
