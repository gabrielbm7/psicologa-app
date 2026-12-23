import type { Metadata } from "next";
import { canChange, findByToken } from "@/lib/booking";
import { TIPO_LABEL } from "@/lib/config";
import { formatDateTime, formatDay } from "@/lib/format";
import { toSaoPauloIso } from "@/lib/slots";
import ChangeClient from "./ChangeClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Alterar consulta",
  robots: { index: false },
};

export default async function AlterarPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const appt = await findByToken(token);

  if (!appt || appt.status !== "CONFIRMADO") {
    return (
      <Shell>
        <h1 className="text-[34px] font-bold leading-tight tracking-tight text-ink">
          Consulta não encontrada
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-2">
          Este link não é válido ou a consulta foi cancelada. Em caso de dúvida,
          fale com a psicóloga.
        </p>
      </Shell>
    );
  }

  const atual = (
    <p className="glass mt-4 rounded-[22px] p-4 text-[15px] text-ink-2">
      Consulta atual
      <br />
      <strong className="text-[17px] text-ink">
        {formatDateTime(appt.startUtc)}
      </strong>
      <br />
      {TIPO_LABEL[appt.tipo]} · horário de Brasília
    </p>
  );

  if (!canChange(appt)) {
    return (
      <Shell>
        <h1 className="text-[34px] font-bold leading-tight tracking-tight text-ink">
          Não é mais possível alterar
        </h1>
        {atual}
        <p className="mt-3 text-[17px] leading-relaxed text-ink-2">
          O prazo para alterar era até as 10h de {formatDay(appt.startUtc)}. Se
          precisar, fale diretamente com a psicóloga.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-[34px] font-bold leading-tight tracking-tight text-ink">
        Alterar consulta
      </h1>
      {atual}
      <p className="mt-3 px-1 text-[13px] text-ink-2">
        Você pode alterar até as 10h de {formatDay(appt.startUtc)}, conforme a
        disponibilidade.
      </p>
      <div className="mt-8">
        <ChangeClient token={token} current={toSaoPauloIso(appt.startUtc)} />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="appear mx-auto min-h-dvh max-w-xl px-5 py-12">
      {children}
    </main>
  );
}
