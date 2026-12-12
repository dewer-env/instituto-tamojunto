// Gera o "Pix copia e cola" (BR Code) de um QR Code Pix ESTÁTICO.
//
// Não depende de banco nem de API: segundo o Manual de Padrões para Iniciação
// do Pix (BCB, seção 2.6.4), "o QR Code estático pode ser criado diretamente
// pela automação do usuário recebedor". O app do banco do doador lê a chave,
// consulta o titular no DICT e mostra o nome oficial da conta.
//
// Estrutura (EMV QRCPS-MPM / BR Code):
//   00 versão · 26 conta (GUI + chave + info) · 52 MCC · 53 moeda · 54 valor
//   58 país · 59 nome · 60 cidade · 62-05 txid · 63 CRC16

export type DadosPixEstatico = {
  chave: string;
  nome: string; // até 25 caracteres
  cidade: string; // até 15 caracteres
  valor?: number; // sem valor, o doador digita no app
  txid?: string; // até 25 caracteres alfanuméricos; "***" quando ausente
  info?: string; // texto livre curto mostrado por alguns bancos
};

function campo(id: string, valor: string): string {
  const tamanho = valor.length.toString().padStart(2, "0");
  if (valor.length > 99) throw new Error(`Campo ${id} excede 99 caracteres`);
  return `${id}${tamanho}${valor}`;
}

/** Remove acentos e caracteres fora do padrão, e corta no limite do campo. */
function limpar(texto: string, limite: number): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .slice(0, limite)
    .trim();
}

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), exigido no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function gerarPixCopiaECola(dados: DadosPixEstatico): string {
  const txid = dados.txid ? dados.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) : "***";

  const conta =
    campo("00", "br.gov.bcb.pix") +
    campo("01", dados.chave) +
    (dados.info ? campo("02", limpar(dados.info, 40)) : "");

  const semCrc =
    campo("00", "01") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") + // BRL
    (dados.valor ? campo("54", dados.valor.toFixed(2)) : "") +
    campo("58", "BR") +
    campo("59", limpar(dados.nome, 25)) +
    campo("60", limpar(dados.cidade, 15)) +
    campo("62", campo("05", txid)) +
    "6304";

  return semCrc + crc16(semCrc);
}

/** Identificador único por doação, para conciliar com o extrato (até 25 chars). */
export function gerarTxid(): string {
  const data = new Date().toISOString().slice(2, 10).replace(/-/g, ""); // AAMMDD
  const aleatorio = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  return `TJ${data}${aleatorio}`; // ex.: TJ261212A1B2C3D4 (16 chars)
}
