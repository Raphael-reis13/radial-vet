import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Radial Vet — Gestão",
  description: "Gestão de atendimentos de diagnóstico por imagem veterinário",
};

export const viewport: Viewport = {
  themeColor: "#02162f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
