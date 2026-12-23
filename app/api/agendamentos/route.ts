import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { appUrl, parseTipo, priceCents } from "@/lib/config";
import { appointmentTitle, reserveSlot, SlotUnavailableError, TooManyRequestsError } from "@/lib/booking";
import { getProvider } from "@/lib/google";
import { createPreference } from "@/lib/mercadopago";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function bad(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

/** Hash do IP (a Vercel informa o IP real em x-forwarded-for). */
function clientHash(req: NextRequest): string | null {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip");
  if (!ip) return null;
  return createHash("sha256").update(`${ip}|${process.env.ADMIN_KEY || ""}`).digest("hex").slice(0, 32);
}

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") || 0) > 4000) return bad("Dados inválidos.", 413);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Dados inválidos.");
  }
  // Campo invisível: pessoas não preenchem, robôs costumam preencher.
  if (body.website) return bad("Dados inválidos.");

  const tipo = parseTipo(String(body.tipo ?? ""));
  const nome = String(body.nome ?? "").trim().replace(/\s+/g, " ");
  const email = String(body.email ?? "").trim().toLowerCase();
  const telefone = String(body.telefone ?? "").replace(/\D/g, "");
  const start = new Date(String(body.start ?? ""));

  if (!tipo) return bad("Escolha online ou presencial.");
  if (Number.isNaN(start.getTime())) return bad("Escolha um horário.");
  if (nome.length < 3 || nome.length > 100) return bad("Informe seu nome completo.");
  if (!EMAIL_RE.test(email) || email.length > 200) return bad("Informe um e-mail válido.");
  if (telefone.length < 10 || telefone.length > 13) return bad("Informe um WhatsApp válido, com DDD.");
  if (body.consentimento !== true) return bad("É preciso concordar com o uso dos dados para agendar.");

  const price = priceCents(tipo);
  if (!price) {
    console.error("Preço da sessão não configurado (PRECO_SESSAO / PRECO_ONLINE / PRECO_PRESENCIAL).");
    return bad("Agendamento indisponível no momento.", 503);
  }

  const provider = await getProvider();
  if (!provider) return bad("Agenda ainda não configurada.", 503);

  let appt;
  try {
    appt = await reserveSlot({
      providerId: provider.id,
      tipo,
      start,
      nome,
      email,
      telefone,
      priceCents: price,
      clientHash: clientHash(req),
    });
  } catch (e) {
    if (e instanceof SlotUnavailableError) return bad(e.message, 409);
    if (e instanceof TooManyRequestsError) return bad(e.message, 429);
    console.error("Erro ao reservar horário:", e);
    return bad("Não foi possível reservar o horário. Tente novamente.", 500);
  }

  try {
    const pref = await createPreference({
      appointmentId: appt.id,
      title: appointmentTitle(tipo),
      priceCents: price,
      payerName: nome,
      payerEmail: email,
      expiresAt: appt.holdExpiresAt!,
      baseUrl: appUrl(req.nextUrl.origin),
    });
    await prisma.appointment.update({ where: { id: appt.id }, data: { mpPreferenceId: pref.id } });
    return NextResponse.json({ id: appt.id, checkoutUrl: pref.checkoutUrl });
  } catch (e) {
    console.error("Erro ao criar cobrança:", e);
    await prisma.appointment.update({
      where: { id: appt.id },
      data: { status: "CANCELADO", note: "Falha ao gerar o pagamento." },
    });
    return bad("Não foi possível gerar o pagamento. Tente novamente em instantes.", 502);
  }
}
