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

// Cada coluna é localizada pelo NOME do cabeçalho, não pela posição: a equipe
// pode inserir, mover ou reordenar colunas sem desalinhar os dados. Se um
// cabeçalho for apagado, o script o recria no fim da linha 1.
const COLUNAS = [
  ["Data", (d) => new Date(d.data || Date.now())],
  ["Identificador (txid)", (d) => d.txid || ""],
  ["Frequência", (d) => (d.frequencia === "mensal" ? "Mensal" : "Única")],
  ["Causa", (d) => d.causa || ""],
  ["Valor (R$)", (d) => Number(d.valor) || 0],
  ["Nome", (d) => d.nome || ""],
  ["E-mail", (d) => d.email || ""],
  ["WhatsApp", (d) => d.whatsapp || ""],
  ["Consentimento aceito", (d) => d.consentimento || ""],
  ["Pix conferido no extrato?", () => ""], // preenchido pela equipe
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
    const cabecalhos = garantirCabecalhos(aba);
    const linha = new Array(cabecalhos.length).fill("");
    COLUNAS.forEach(([nome, valor]) => {
      linha[cabecalhos.indexOf(nome)] = valor(dados);
    });
    aba.appendRow(linha);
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
    aba.appendRow(COLUNAS.map(([nome]) => nome));
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, COLUNAS.length).setFontWeight("bold");
  }
  return aba;
}

/** Lê a linha 1 e recria no fim qualquer cabeçalho do site que tenha sumido. */
function garantirCabecalhos(aba) {
  const largura = Math.max(aba.getLastColumn(), 1);
  const cabecalhos = aba
    .getRange(1, 1, 1, largura)
    .getValues()[0]
    .map((c) => String(c).trim());

  COLUNAS.forEach(([nome]) => {
    if (!cabecalhos.includes(nome)) {
      cabecalhos.push(nome);
      aba.getRange(1, cabecalhos.length).setValue(nome).setFontWeight("bold");
    }
  });
  return cabecalhos;
}

function resposta(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
