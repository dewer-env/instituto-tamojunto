import { CAUSAS_ATIVAS } from "@/lib/doacao";
import { provedorAtivo } from "@/lib/provisorio";
import BotaoContribuir from "./BotaoContribuir";

export default function Doacao() {
  const provedor = provedorAtivo();
  const destaque = CAUSAS_ATIVAS.length === 1;
  return (
    <section
      id="doe"
      className="relative overflow-hidden site-px section-py"
      style={{ background: "var(--color-secundaria)" }}
    >
      {/* Ondas no topo da seção */}
      <svg
        aria-hidden="true"
        className="absolute top-0 left-0 w-full h-[50px] md:h-[90px] pointer-events-none"
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
      >
        <path
          d="M0,40 C120,0 240,80 360,40 C480,0 600,80 720,40 C840,0 960,80 1080,40 C1200,0 1320,80 1440,40 L1440,0 L0,0 Z"
          fill="var(--color-fundo)"
        />
      </svg>

      {/* Título */}
      <h2
        className="text-3xl md:text-5xl lg:text-6xl font-bold leading-tight text-center mb-3"
        style={{ color: "var(--color-branco)" }}
      >
        MILAGRES QUE
        <br />
        TRANSFORMAM
      </h2>

      {/* Subtítulo */}
      <p
        className="text-lg md:text-2xl italic tracking-[0.04em] text-center mb-16"
        style={{ color: "var(--color-branco)", opacity: 0.75 }}
      >
        Faça parte dessa transformação.
      </p>

      {/* Texto */}
      <p
        className="text-lg md:text-xl leading-relaxed text-center max-w-3xl mx-auto mb-20"
        style={{ color: "var(--color-branco)", opacity: 0.8 }}
      >
        O Instituto Tamo Junto conecta pessoas, projetos e iniciativas que geram
        impacto na comunidade. Você escolhe como participar. Junto, cada
        contribuição ganha força!
      </p>

      {/* Cards (com uma causa só, vira um card centralizado em destaque) */}
      <div
        className={
          destaque
            ? "max-w-xl mx-auto"
            : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6"
        }
      >
        {CAUSAS_ATIVAS.map(({ slug, nome, tagline }, i) => (
          <div
            key={slug}
            className={`group flex flex-col hover:-translate-y-2 hover:shadow-[0_16px_40px_rgba(0,0,0,0.18)] transition-all duration-300 ${
              destaque
                ? "items-center text-center px-8 py-10 sm:px-14 sm:py-12"
                : "px-7 py-9 sm:last:col-span-2 lg:last:col-span-1"
            }`}
            style={{ background: "var(--color-branco)" }}
          >
            {/* Índice */}
            {!destaque && (
              <span
                className="text-3xl font-bold leading-none mb-5"
                style={{ color: "var(--color-secundaria)" }}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
            )}

            {/* Nome + tagline */}
            <p
              className={`font-bold leading-snug ${destaque ? "text-2xl md:text-3xl mb-4" : "text-lg mb-2"}`}
              style={{ color: "var(--color-texto)" }}
            >
              {nome}
            </p>
            <p
              className={`leading-relaxed ${destaque ? "text-sm md:text-base mb-10" : "text-xs mb-8"}`}
              style={{ color: "var(--color-texto)", opacity: destaque ? 0.65 : 0.5 }}
            >
              {tagline}
            </p>

            {/* Botão: abre o modal de doação (Pix provisório ou Asaas, conforme PAGAMENTO_PROVEDOR) */}
            <BotaoContribuir causa={slug} provedor={provedor} />
          </div>
        ))}
      </div>
    </section>
  );
}
