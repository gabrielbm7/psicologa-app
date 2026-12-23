import { NextRequest, NextResponse } from "next/server";
import { parseTipo } from "@/lib/config";
import { availableSlots } from "@/lib/booking";
import { getProvider } from "@/lib/google";
import { toSaoPauloIso } from "@/lib/slots";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const tipo = parseTipo(req.nextUrl.searchParams.get("tipo"));
  if (!tipo) return NextResponse.json({ error: "Modalidade inválida." }, { status: 400 });

  try {
    const provider = await getProvider();
    if (!provider) {
      return NextResponse.json({ error: "Agenda ainda não configurada." }, { status: 503 });
    }
    const slots = await availableSlots(provider.id, tipo);
    return NextResponse.json({ slots: slots.map(toSaoPauloIso) });
  } catch (e) {
    console.error("Erro ao calcular horários:", e);
    return NextResponse.json(
      { error: "Não foi possível carregar os horários agora. Tente novamente em instantes." },
      { status: 500 }
    );
  }
}
