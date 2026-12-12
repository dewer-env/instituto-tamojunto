import type { Metadata } from "next";
import Link from "next/link";
import HeaderColorida from "../../_components/HeaderColorida";

export const metadata: Metadata = {
  title: "Obrigado pela doação",
  robots: { index: false },
};

// Destino do `successUrl` do Checkout Asaas. Isto NÃO confirma o pagamento
// (quem confirma é o webhook), então o texto fala em "recebemos seu pedido".
export default async function ObrigadoPage({
  searchParams,
}: {
  searchParams: Promise<{ frequencia?: string }>;
}) {
  const { frequencia } = await searchParams;
  const mensal = frequencia === "mensal";

  return (
    <main style={{ background: "var(--color-fundo)" }} className="flex-1">
      <HeaderColorida />

      <section className="site-px py-24 md:py-32 text-center max-w-3xl mx-auto">
        <p
          className="text-xs tracking-[0.25em] uppercase mb-6"
          style={{ color: "var(--color-secundaria)" }}
        >
          {mensal ? "Doação mensal" : "Doação"}
        </p>
        <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-8">
          Obrigado por fazer parte!
        </h1>
        <p className="text-lg md:text-xl leading-relaxed opacity-75 mb-4">
          {mensal
            ? "Recebemos sua doação mensal. A cobrança será feita automaticamente no seu cartão todo mês, e você pode cancelar quando quiser."
            : "Recebemos sua doação. Assim que o pagamento for confirmado, você receberá um e-mail com o comprovante."}
        </p>
        <p className="text-base italic opacity-60 mb-14">
          Junto, cada contribuição ganha força.
        </p>
        <Link
          href="/"
          className="inline-block text-sm tracking-widest border px-8 py-3 border-texto hover:bg-texto hover:text-branco transition-colors duration-300"
        >
          Voltar ao site
        </Link>
      </section>
    </main>
  );
}
