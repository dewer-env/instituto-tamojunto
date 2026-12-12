"use client";

import { useState } from "react";
import { getCausa, type CausaSlug } from "@/lib/doacao";
import DoacaoModal from "./DoacaoModal";

export default function BotaoContribuir({ causa }: { causa: CausaSlug }) {
  const [aberto, setAberto] = useState(false);
  const dados = getCausa(causa);
  if (!dados) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="mt-auto block w-full text-center text-xs tracking-widest py-3 border border-texto text-texto bg-transparent transition-colors duration-300 hover:bg-texto hover:text-branco"
      >
        Quero contribuir
      </button>
      {aberto && <DoacaoModal causa={dados} onClose={() => setAberto(false)} />}
    </>
  );
}
