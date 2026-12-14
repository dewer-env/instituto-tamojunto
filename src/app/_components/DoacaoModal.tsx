"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  CHAVE_PIX_EXIBICAO,
  TEXTO_CONSENTIMENTO,
  VALORES_SUGERIDOS,
  VALOR_MINIMO,
  WHATSAPP,
  cpfValido,
  emailValido,
  formatarCpf,
  formatarReais,
  parseValor,
  somenteDigitos,
  type Causa,
  type Frequencia,
  type Metodo,
  type Provedor,
} from "@/lib/doacao";

export type { Provedor };

type Cobranca = {
  id: string;
  valor: number;
  frequencia: Frequencia;
  qrCodeBase64: string;
  copiaECola: string;
  sandbox: boolean;
  /** Pix estático (fase provisória): sem confirmação automática. */
  estatico: boolean;
};

type Etapa = "formulario" | "pix" | "pago";

const INTERVALO_POLLING_MS = 4000;

export default function DoacaoModal({
  causa,
  provedor,
  onClose,
}: {
  causa: Causa;
  provedor: Provedor;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [etapa, setEtapa] = useState<Etapa>("formulario");
  const [cobranca, setCobranca] = useState<Cobranca | null>(null);

  // <dialog> nativo: foco preso no modal, Esc fecha e trava o scroll da página.
  useEffect(() => {
    dialogRef.current?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // Asaas: consulta o status até o Pix cair. Pix estático não tem como consultar.
  useEffect(() => {
    if (etapa !== "pix" || !cobranca || cobranca.estatico) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/doacoes/${cobranca.id}`).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (data?.pago) setEtapa("pago");
    }, INTERVALO_POLLING_MS);
    return () => clearInterval(timer);
  }, [etapa, cobranca]);

  const fechar = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && fechar()}
      aria-labelledby="doacao-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 bg-branco text-texto backdrop:bg-black/60"
    >
      <div className="relative px-6 py-8 sm:px-10 sm:py-10">
        <button
          type="button"
          onClick={fechar}
          aria-label="Fechar"
          className="absolute top-4 right-4 w-9 h-9 text-2xl leading-none opacity-60 hover:opacity-100"
        >
          ×
        </button>

        <p className="text-xs tracking-widest uppercase opacity-50 mb-2">
          Quero contribuir
        </p>
        <h3 id="doacao-titulo" className="text-2xl font-bold leading-snug mb-6 pr-8">
          {causa.nome}
        </h3>

        {etapa === "formulario" && (
          <Formulario
            causa={causa}
            provedor={provedor}
            onPix={(c) => {
              setCobranca(c);
              setEtapa("pix");
            }}
          />
        )}

        {etapa === "pix" && cobranca && (
          <PagamentoPix cobranca={cobranca} onPago={() => setEtapa("pago")} />
        )}

        {etapa === "pago" && cobranca && (
          <Agradecimento cobranca={cobranca} onClose={fechar} />
        )}
      </div>
    </dialog>
  );
}

/* ---------------------------------------------------------------- */
/* Formulário                                                        */
/* ---------------------------------------------------------------- */

function Formulario({
  causa,
  provedor,
  onPix,
}: {
  causa: Causa;
  provedor: Provedor;
  onPix: (c: Cobranca) => void;
}) {
  const provisorio = provedor === "santander";

  const [frequencia, setFrequencia] = useState<Frequencia>("mensal");
  const [metodoEscolhido, setMetodo] = useState<Metodo>("pix");
  const [valorSelecionado, setValorSelecionado] = useState<number | "outro">(
    VALORES_SUGERIDOS.mensal[0],
  );
  const [valorOutro, setValorOutro] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Na fase provisória só existe Pix.
  const metodo: Metodo = provisorio ? "pix" : metodoEscolhido;
  const mensal = frequencia === "mensal";
  const valores = VALORES_SUGERIDOS[frequencia];
  const valor =
    valorSelecionado === "outro" ? parseValor(valorOutro) : valorSelecionado;
  const valorValido = Number.isFinite(valor) && valor >= VALOR_MINIMO;

  // Quais dados pessoais pedir:
  // - Provisório (mensal ou única): nome, e-mail, WhatsApp opcional e consentimento.
  // - Asaas + Pix: nome, e-mail e CPF (exigidos para emitir a cobrança).
  // - Asaas + cartão: nenhum (o checkout do Asaas coleta).
  const pedeDados = provisorio || metodo === "pix";
  const pedeCpf = !provisorio && metodo === "pix";
  const pedeConsentimento = provisorio;

  function trocarFrequencia(f: Frequencia) {
    setFrequencia(f);
    // O texto da autorização muda com a frequência: o aceite precisa ser refeito.
    if (f !== frequencia) setConsentimento(false);
    if (valorSelecionado !== "outro" && !VALORES_SUGERIDOS[f].includes(valorSelecionado)) {
      setValorSelecionado(VALORES_SUGERIDOS[f][0]);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (!valorValido) {
      return setErro(`O valor mínimo é ${formatarReais(VALOR_MINIMO)}.`);
    }
    if (pedeDados) {
      if (nome.trim().length < 3) return setErro("Informe seu nome completo.");
      if (!emailValido(email)) return setErro("Informe um e-mail válido.");
    }
    if (pedeCpf && !cpfValido(cpf)) return setErro("Informe um CPF válido.");
    if (pedeConsentimento && !consentimento) {
      return setErro("Precisamos da sua autorização para guardar seus dados.");
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/doacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          causa: causa.slug,
          frequencia,
          metodo,
          valor,
          ...(pedeDados && { nome, email }),
          ...(pedeCpf && { cpf }),
          ...(pedeConsentimento && { whatsapp, consentimento }),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro ?? "Erro ao iniciar a doação.");

      if (data.tipo === "redirecionar") {
        window.location.assign(data.url); // página segura do Asaas
        return; // mantém "enviando" enquanto navega
      }
      onPix({ ...data, estatico: data.tipo === "pix-estatico" });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao iniciar a doação.");
    }
    setEnviando(false);
  }

  const inputClass =
    "w-full border border-black/25 bg-transparent px-3 py-2.5 text-base focus:outline-none focus:border-texto";

  const textoBotao = enviando
    ? metodo === "pix"
      ? "Gerando Pix..."
      : "Abrindo pagamento..."
    : `${metodo === "pix" ? "Doar" : "Continuar"} ${valorValido ? formatarReais(valor) : ""}${mensal && valorValido ? "/mês" : ""}`;

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      {/* Frequência */}
      <Segmentado
        legenda="Frequência"
        opcoes={[
          { valor: "mensal", rotulo: "Mensal" },
          { valor: "unica", rotulo: "Única" },
        ]}
        selecionado={frequencia}
        onChange={(v) => trocarFrequencia(v as Frequencia)}
      />

      {/* Valor */}
      <fieldset>
        <legend className="text-sm mb-2">
          Valor {mensal && <span className="opacity-50">(por mês)</span>}
        </legend>
        <div className="grid grid-cols-4 gap-2">
          {valores.map((v) => (
            <BotaoOpcao
              key={v}
              ativo={valorSelecionado === v}
              onClick={() => setValorSelecionado(v)}
            >
              R$ {v}
            </BotaoOpcao>
          ))}
          <BotaoOpcao
            ativo={valorSelecionado === "outro"}
            onClick={() => setValorSelecionado("outro")}
          >
            Outro
          </BotaoOpcao>
        </div>
        {valorSelecionado === "outro" && (
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 80,00"
            aria-label="Outro valor em reais"
            value={valorOutro}
            onChange={(e) => setValorOutro(e.target.value.replace(/[^\d,.]/g, ""))}
            className={`${inputClass} mt-2`}
            autoFocus
          />
        )}
      </fieldset>

      {/* Forma de pagamento */}
      {provisorio ? (
        <p className="text-xs leading-relaxed opacity-60 -mt-2">
          {mensal
            ? "Pagamento por Pix. Depois da 1ª doação, mostramos como programar o Pix para todo mês no app do seu banco."
            : "Pagamento por Pix. O QR Code aparece aqui mesmo, é só pagar pelo app do seu banco."}
        </p>
      ) : (
        <div>
          <Segmentado
            legenda="Forma de pagamento"
            opcoes={[
              { valor: "pix", rotulo: "Pix" },
              { valor: "cartao", rotulo: "Cartão de crédito" },
            ]}
            selecionado={metodo}
            onChange={(v) => setMetodo(v as Metodo)}
          />
          <p className="text-xs leading-relaxed opacity-60 mt-2">
            {metodo === "pix" && mensal &&
              "Ao pagar a 1ª doação, seu banco vai oferecer o Pix Automático. Autorizando, as próximas são debitadas sozinhas todo mês."}
            {metodo === "pix" && !mensal &&
              "O QR Code aparece aqui mesmo. É só pagar pelo app do seu banco."}
            {metodo === "cartao" &&
              "Você vai para o ambiente seguro do Asaas para informar o cartão e volta ao site no final. Os dados do cartão não passam pelo nosso servidor."}
          </p>
        </div>
      )}

      {/* Dados do doador */}
      {pedeDados && (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            Nome completo
            <input
              type="text"
              autoComplete="name"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            E-mail
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </label>
          {pedeConsentimento && (
            <label className="flex flex-col gap-1.5 text-sm">
              <span>
                WhatsApp <span className="opacity-50">(opcional)</span>
              </span>
              <input
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="(82) 99999-9999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(formatarTelefone(e.target.value))}
                className={inputClass}
              />
            </label>
          )}
          {pedeCpf && (
            <label className="flex flex-col gap-1.5 text-sm">
              CPF
              <input
                type="text"
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(e) => setCpf(formatarCpf(e.target.value))}
                className={inputClass}
              />
              <span className="text-xs opacity-50">
                Exigido pelo banco para emitir a cobrança Pix.
              </span>
            </label>
          )}
          {pedeConsentimento && (
            <label className="flex gap-3 items-start text-xs leading-relaxed cursor-pointer">
              <input
                type="checkbox"
                checked={consentimento}
                onChange={(e) => setConsentimento(e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0 accent-black"
              />
              <span className="opacity-75">{TEXTO_CONSENTIMENTO[frequencia]}</span>
            </label>
          )}
        </div>
      )}

      {erro && (
        <p role="alert" className="text-sm text-red-700">
          {erro}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="py-3.5 text-sm tracking-widest uppercase bg-texto text-branco hover:opacity-85 disabled:opacity-50 transition-opacity"
      >
        {textoBotao}
      </button>

      <a
        href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(causa.mensagem)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-center text-xs underline underline-offset-4 opacity-60 hover:opacity-100"
      >
        Prefere falar com a gente? Chame no WhatsApp
      </a>
    </form>
  );
}

function formatarTelefone(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function Segmentado({
  legenda,
  opcoes,
  selecionado,
  onChange,
}: {
  legenda: string;
  opcoes: { valor: string; rotulo: string }[];
  selecionado: string;
  onChange: (valor: string) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm mb-2">{legenda}</legend>
      <div className="grid grid-cols-2 gap-2">
        {opcoes.map((o) => (
          <BotaoOpcao
            key={o.valor}
            ativo={selecionado === o.valor}
            onClick={() => onChange(o.valor)}
          >
            {o.rotulo}
          </BotaoOpcao>
        ))}
      </div>
    </fieldset>
  );
}

function BotaoOpcao({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`py-2.5 px-1 text-sm border transition-colors ${
        ativo
          ? "bg-texto text-branco border-texto"
          : "border-black/25 hover:border-texto"
      }`}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- */
/* Pix                                                               */
/* ---------------------------------------------------------------- */

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex">
      <input
        readOnly
        value={texto}
        aria-label={rotulo}
        onFocus={(e) => e.target.select()}
        className="flex-1 min-w-0 border border-black/25 border-r-0 bg-transparent px-3 py-2 text-xs font-mono"
      />
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2500);
        }}
        className="shrink-0 px-4 text-xs tracking-widest uppercase bg-texto text-branco"
      >
        {copiado ? "Copiado!" : "Copiar"}
      </button>
    </div>
  );
}

function PagamentoPix({
  cobranca,
  onPago,
}: {
  cobranca: Cobranca;
  onPago: () => void;
}) {
  const [simulando, setSimulando] = useState(false);
  const mensal = cobranca.frequencia === "mensal";

  async function simular() {
    setSimulando(true);
    const res = await fetch(`/api/doacoes/${cobranca.id}/simular`, {
      method: "POST",
    }).catch(() => null);
    setSimulando(false);
    if (res?.ok) onPago();
  }

  return (
    <div className="flex flex-col items-center text-center gap-5">
      <p className="text-sm opacity-70">
        Escaneie o QR Code no app do seu banco para doar{" "}
        <strong>{formatarReais(cobranca.valor)}</strong>
        {mensal && cobranca.estatico && " (1ª doação)"}
        {mensal && !cobranca.estatico && "/mês"}.
      </p>

      <Image
        src={`data:image/png;base64,${cobranca.qrCodeBase64}`}
        alt="QR Code Pix da doação"
        width={220}
        height={220}
        unoptimized
        className="border border-black/10 bg-white p-2"
      />

      {mensal && !cobranca.estatico && (
        <p className="text-xs leading-relaxed bg-secao px-4 py-3 text-left">
          <strong>Dica:</strong> depois de pagar, aceite a oferta de{" "}
          <strong>Pix Automático</strong> no app do banco. Assim as próximas
          doações são debitadas sozinhas, sem precisar de um novo QR Code.
        </p>
      )}

      <div className="w-full text-left">
        <p className="text-xs mb-1.5 opacity-60">Ou use o Pix copia e cola:</p>
        <BotaoCopiar texto={cobranca.copiaECola} rotulo="Código Pix copia e cola" />
      </div>

      {/* Fase provisória: recorrência pelo Pix Agendado do próprio doador */}
      {mensal && cobranca.estatico && (
        <div className="w-full bg-secao px-4 py-4 text-left text-xs leading-relaxed flex flex-col gap-3">
          <p>
            <strong>Para doar todo mês:</strong> no app do seu banco, procure{" "}
            <strong>Pix agendado</strong> (ou Pix programado/recorrente), escolha
            a frequência <strong>mensal</strong> e use a chave CNPJ do instituto:
          </p>
          <BotaoCopiar texto={CHAVE_PIX_EXIBICAO} rotulo="Chave Pix CNPJ do instituto" />
          <p className="opacity-70">
            Quando a doação mensal automática estiver disponível, avisaremos
            você pelo contato informado.
          </p>
        </div>
      )}

      {cobranca.estatico ? (
        <button
          type="button"
          onClick={onPago}
          className="w-full py-3 text-xs tracking-widest uppercase bg-texto text-branco hover:opacity-85 transition-opacity"
        >
          Já fiz o Pix
        </button>
      ) : (
        <p className="flex items-center gap-2 text-xs opacity-60" aria-live="polite">
          <span className="inline-block w-2 h-2 rounded-full bg-secundaria animate-pulse" />
          Aguardando confirmação do pagamento...
        </p>
      )}

      {cobranca.sandbox && (
        <div className="w-full border border-dashed border-black/30 p-4 text-left">
          <p className="text-xs mb-3 opacity-70">
            <strong>Ambiente de testes (sandbox).</strong> Nenhum dinheiro real é
            movimentado. Use o botão abaixo para simular o pagamento.
          </p>
          <button
            type="button"
            onClick={simular}
            disabled={simulando}
            className="w-full py-2.5 text-xs tracking-widest uppercase border border-texto hover:bg-texto hover:text-branco disabled:opacity-50 transition-colors"
          >
            {simulando ? "Simulando..." : "Simular pagamento"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Agradecimento                                                     */
/* ---------------------------------------------------------------- */

function Agradecimento({
  cobranca,
  onClose,
}: {
  cobranca: Cobranca;
  onClose: () => void;
}) {
  const mensal = cobranca.frequencia === "mensal";
  const valor = <strong>{formatarReais(cobranca.valor)}</strong>;

  let texto: React.ReactNode;
  if (cobranca.estatico) {
    // Sem confirmação automática: não afirmar que o dinheiro chegou.
    texto = mensal ? (
      <>
        Obrigado por escolher doar {valor} por mês! Vamos conferir sua 1ª
        doação e, quando a doação mensal automática estiver disponível, entraremos
        em contato.
      </>
    ) : (
      <>Obrigado pela sua doação de {valor}! Vamos conferir o pagamento por aqui.</>
    );
  } else {
    texto = mensal ? (
      <>
        Sua doação mensal de {valor} está ativa. Se você ativou o Pix Automático,
        as próximas serão debitadas sozinhas; caso contrário, enviaremos a
        cobrança por e-mail todo mês.
      </>
    ) : (
      <>Recebemos sua doação de {valor}. Juntos, cada contribuição ganha força.</>
    );
  }

  return (
    <div className="text-center flex flex-col items-center gap-4 py-4">
      <p className="text-4xl" aria-hidden="true">
        ♥
      </p>
      <p className="text-xl font-bold">Obrigado por fazer parte!</p>
      <p className="text-sm opacity-70 max-w-sm">{texto}</p>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 px-8 py-3 text-xs tracking-widest uppercase border border-texto hover:bg-texto hover:text-branco transition-colors"
      >
        Fechar
      </button>
    </div>
  );
}
