/**
 * Apps Script da planilha de doações do Instituto Tamo Junto (fase provisória).
 *
 * Recebe cada doação iniciada no site e grava uma linha na aba "Doações".
 * Configuração: ver docs/planilha-doacoes.md.
 *
 * Em Configurações do projeto → Propriedades do script, crie:
 *   TOKEN = (mesmo valor de PLANILHA_TOKEN no servidor do site)
 */

const ABA = "Doações";
const COLUNAS = [
  "Data",
  "Identificador (txid)",
  "Frequência",
  "Causa",
  "Valor (R$)",
  "Nome",
  "E-mail",
  "WhatsApp",
  "Consentimento aceito",
  "Pix conferido no extrato?",
];

function doPost(e) {
  let dados;
  try {
    dados = JSON.parse(e.postData.contents);
  } catch (erro) {
    return resposta({ ok: false, erro: "JSON inválido" });
  }

  const token = PropertiesService.getScriptProperties().getProperty("TOKEN");
  if (!token || dados.token !== token) {
    return resposta({ ok: false, erro: "Não autorizado" });
  }

  // Evita linhas embaralhadas se duas doações chegarem ao mesmo tempo.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const aba = obterAba();
    aba.appendRow([
      new Date(dados.data || Date.now()),
      dados.txid || "",
      dados.frequencia === "mensal" ? "Mensal" : "Única",
      dados.causa || "",
      Number(dados.valor) || 0,
      dados.nome || "",
      dados.email || "",
      dados.whatsapp || "",
      dados.consentimento || "",
      "", // preenchido pela equipe ao conferir o extrato
    ]);
  } finally {
    lock.releaseLock();
  }

  return resposta({ ok: true });
}

function obterAba() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let aba = planilha.getSheetByName(ABA);
  if (!aba) {
    aba = planilha.insertSheet(ABA);
    aba.appendRow(COLUNAS);
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, COLUNAS.length).setFontWeight("bold");
  }
  return aba;
}

function resposta(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
