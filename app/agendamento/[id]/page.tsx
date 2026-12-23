import type { Metadata } from "next";
import StatusClient from "./StatusClient";

export const metadata: Metadata = {
  title: "Seu agendamento",
  robots: { index: false },
};

export default async function AgendamentoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="mx-auto min-h-dvh max-w-xl px-5 py-14">
      <StatusClient id={id} />
    </main>
  );
}
