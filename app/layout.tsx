import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

const nome = process.env.NEXT_PUBLIC_NOME_PROFISSIONAL;

export const metadata: Metadata = {
  title: nome ? `Agendar consulta – ${nome}` : "Agendar consulta",
  description: "Agende sua sessão de psicoterapia online ou presencial.",
};

export const viewport: Viewport = { themeColor: "#eef1f4" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className={`${geist.variable} antialiased`}>{children}</body>
    </html>
  );
}
