import Link from "next/link";
import {
  formatBRL,
  NOME_PROFISSIONAL,
  priceCents,
  type Tipo,
} from "@/lib/config";
import BookingClient from "./booking/ui/BookingClient";

export const dynamic = "force-dynamic";

export default function Home() {
  const prices: Record<Tipo, string | null> = {
    ONLINE: priceCents("ONLINE") ? formatBRL(priceCents("ONLINE")!) : null,
    PRESENCIAL: priceCents("PRESENCIAL")
      ? formatBRL(priceCents("PRESENCIAL")!)
      : null,
  };

  return (
    <main className="mx-auto min-h-dvh max-w-xl px-5 pb-16 pt-10 sm:pt-16">
      <header className="appear mb-9">
        <div className="glass mb-5 grid size-16 place-items-center rounded-[22px] text-[22px] font-semibold text-accent">
          {iniciais(NOME_PROFISSIONAL)}
        </div>
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent">
          Psicoterapia
        </p>
        <h1 className="mt-1 text-[34px] font-bold leading-[1.1] tracking-tight text-ink">
          {NOME_PROFISSIONAL
            ? `Agende sua sessão com ${NOME_PROFISSIONAL}`
            : "Agende sua sessão"}
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-2">
          Sessões de 50 minutos, online ou presenciais. Confirmada assim que o
          pagamento é aprovado.
        </p>
      </header>
      <BookingClient prices={prices} />
      <footer className="mt-14 text-center text-[13px] text-ink-2">
        <Link href="/privacidade" className="hover:text-ink">
          Como seus dados são usados
        </Link>
      </footer>
    </main>
  );
}

function iniciais(nome: string): string {
  const partes = nome
    .replace(/^(dra?\.?|psic\.?)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  if (!partes.length) return "Ψ";
  return (
    partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : "")
  ).toUpperCase();
}
