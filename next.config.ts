import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Em dev, o site é aberto em 127.0.0.1 porque o Checkout do Asaas recusa
  // "localhost" como URL de retorno. Sem isto, o Next bloqueia os scripts de
  // desenvolvimento nessa origem e os botões param de funcionar.
  // Só vale para `next dev`; não tem efeito em produção.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
