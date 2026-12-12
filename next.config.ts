import type { NextConfig } from "next";

// O sistema é todo autenticado e dinâmico (dados mudam a cada lançamento),
// então não usamos Cache Components / prerender.
const nextConfig: NextConfig = {
  // Permite abrir o servidor de desenvolvimento por outro aparelho da mesma rede Wi-Fi (só vale em npm run dev).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
