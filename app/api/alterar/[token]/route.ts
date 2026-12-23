import { NextRequest, NextResponse } from "next/server";
import { appUrl } from "@/lib/config";
import {
  availableSlots,
  canChange,
  ChangeNotAllowedError,
  findByToken,
  rescheduleAppointment,
  SlotUnavailableError,
} from "@/lib/booking";
import { toSaoPauloIso } from "@/lib/slots";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

// Horários livres para remarcar (mesma modalidade).
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { token } = await params;
  const appt = await findByToken(token);
  if (!appt) return NextResponse.json({ error: "Consulta não encontrada." }, { status: 404 });
  if (!canChange(appt)) return NextResponse.json({ slots: [], canChange: false });
  try {
    const slots = await availableSlots(appt.providerId, appt.tipo);
    return NextResponse.json({ canChange: true, slots: slots.map(toSaoPauloIso) });
  } catch (e) {
    console.error("Erro ao listar horários para alteração:", e);
    return NextResponse.json({ error: "Não foi possível carregar os horários agora." }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { token } = await params;
  let start: Date;
  try {
    start = new Date(String((await req.json()).start ?? ""));
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  if (Number.isNaN(start.getTime())) return NextResponse.json({ error: "Escolha um horário." }, { status: 400 });

  try {
    const r = await rescheduleAppointment(token, start, appUrl(req.nextUrl.origin));
    return NextResponse.json({ start: toSaoPauloIso(r.start) });
  } catch (e) {
    if (e instanceof SlotUnavailableError) return NextResponse.json({ error: e.message }, { status: 409 });
    if (e instanceof ChangeNotAllowedError) return NextResponse.json({ error: e.message }, { status: 403 });
    console.error("Erro ao alterar consulta:", e);
    return NextResponse.json({ error: "Não foi possível alterar agora. Tente novamente." }, { status: 500 });
  }
}
