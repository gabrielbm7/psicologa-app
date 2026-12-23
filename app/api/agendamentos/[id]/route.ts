import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toSaoPauloIso } from "@/lib/slots";

export const dynamic = "force-dynamic";

// Situação de um agendamento, para a página de retorno do pagamento.
// Não expõe dados pessoais: só status, modalidade e horário.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const appt = await prisma.appointment.findUnique({
    where: { id },
    select: { status: true, tipo: true, startUtc: true, holdExpiresAt: true },
  });
  if (!appt) return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });

  let status: "aguardando" | "confirmado" | "expirado" | "cancelado" = "aguardando";
  if (appt.status === "CONFIRMADO") status = "confirmado";
  else if (appt.status === "CANCELADO") status = "cancelado";
  else if (appt.holdExpiresAt && appt.holdExpiresAt < new Date()) status = "expirado";

  return NextResponse.json({ status, tipo: appt.tipo, start: toSaoPauloIso(appt.startUtc) });
}
