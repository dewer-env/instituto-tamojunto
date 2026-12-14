// Dados e validações de doação compartilhados entre cliente e servidor.
// Não colocar nada sensível aqui — este arquivo vai para o navegador.

export const WHATSAPP = "5582981842880"; // WhatsApp do instituto (wa.me: DDI + DDD + número)

// Só as causas com `ativa: true` aparecem no site e são aceitas pela API.
// Por ora (dez/2026) o instituto pediu uma única opção; as demais ficam
// guardadas para voltar quando quiserem.
export const CAUSAS = [
  {
    slug: "apoiar-instituto",
    nome: "Apoiar o Instituto",
    tagline:
      "Fortaleça o trabalho do Instituto Tamo Junto e contribua para ações que cuidam do território e da comunidade.",
    mensagem:
      "Olá! Quero apoiar o Instituto Tamo Junto e fortalecer o trabalho de vocês.",
    ativa: true,
  },
  {
    slug: "apadrinhar-projeto",
    nome: "Apadrinhar um projeto",
    tagline: "Escolha uma iniciativa para apoiar.",
    mensagem: "Olá! Quero apadrinhar um projeto do Instituto Tamo Junto.",
    ativa: false,
  },
  {
    slug: "iniciativas-sustentaveis",
    nome: "Iniciativas sustentáveis",
    tagline: "Contribua para ações que cuidam do território e da comunidade.",
    mensagem:
      "Olá! Quero contribuir com as iniciativas sustentáveis do Instituto Tamo Junto.",
    ativa: false,
  },
  {
    slug: "capacitacao",
    nome: "Capacitação",
    tagline: "Apoie iniciativas de formação e desenvolvimento.",
    mensagem:
      "Olá! Quero apoiar as iniciativas de capacitação do Instituto Tamo Junto.",
    ativa: false,
  },
  {
    slug: "doacao-livre",
    nome: "Doação livre",
    tagline: "Contribua com o valor que fizer sentido para você.",
    mensagem: "Olá! Quero fazer uma doação livre para o Instituto Tamo Junto.",
    ativa: false,
  },
] as const;

export type Causa = (typeof CAUSAS)[number];
export type CausaSlug = Causa["slug"];

export const CAUSAS_ATIVAS: Causa[] = CAUSAS.filter((c) => c.ativa);

export function getCausa(slug: string): Causa | undefined {
  return CAUSAS_ATIVAS.find((c) => c.slug === slug);
}

/** santander = fase provisória (Pix estático); asaas = integração completa. */
export type Provedor = "santander" | "asaas";

export type Frequencia = "mensal" | "unica";
export type Metodo = "pix" | "cartao";

export const FREQUENCIAS: Frequencia[] = ["mensal", "unica"];
export const METODOS: Metodo[] = ["pix", "cartao"];

// Valores propostos pelo instituto (projeção de captação, nov/2026).
// A doação única ainda não tem valores definidos — usando os mesmos por ora.
export const VALORES_SUGERIDOS: Record<Frequencia, number[]> = {
  mensal: [50, 150, 250],
  unica: [50, 150, 250],
};
export const VALOR_MINIMO = 5; // mínimo aceito pelo Asaas para cobranças
export const VALOR_MAXIMO = 50_000;

// RASCUNHO — precisa ser aprovado pelo instituto.
// O texto exato aceito é gravado na planilha junto com o cadastro.
export const TEXTO_CONSENTIMENTO: Record<Frequencia, string> = {
  mensal:
    "Autorizo o Instituto Tamo Junto a guardar meu nome e contato para me avisar quando a doação mensal automática estiver disponível. Posso pedir a exclusão dos meus dados a qualquer momento.",
  unica:
    "Autorizo o Instituto Tamo Junto a guardar meu nome e contato para registrar minha doação e falar comigo sobre ela. Posso pedir a exclusão dos meus dados a qualquer momento.",
};

export const CHAVE_PIX_EXIBICAO = "41.579.203/0001-61"; // CNPJ, formatado para o doador

/** Status do Asaas que significam "dinheiro recebido". */
export const STATUS_PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

export function formatarCpf(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

export function cpfValido(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  const digito = (base: string) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * (base.length + 1 - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  const d1 = digito(cpf.slice(0, 9));
  const d2 = digito(cpf.slice(0, 10));
  return d1 === Number(cpf[9]) && d2 === Number(cpf[10]);
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Aceita "25", "25,50", "1.234,56" ou número. */
export function parseValor(valor: string | number): number {
  if (typeof valor === "number") return valor;
  const normalizado = valor.trim().replace(/\./g, "").replace(",", ".");
  return Number(normalizado);
}

export function formatarReais(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
