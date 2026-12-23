// Regras de negócio: disponibilidade, reserva e confirmação após pagamento.
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { HOLD_MINUTES, TIPO_LABEL, type Tipo } from "./config";
import { candidateSlots, cutoffFor, removeBusy, sessionEnd, slotsWindow, type Interval } from "./slots";
import { createCalendarEvent, getBusy, moveCalendarEvent, sendGmail } from "./google";
import { confirmationEmail } from "./email";
import type { MpPayment } from "./mercadopago";

/** Consultas que ocupam a agenda: confirmadas ou reservadas ainda válidas. */
async function dbBusy(providerId: string, window: Interval, now: Date, excludeId?: string): Promise<Interval[]> {
  const rows = await prisma.appointment.findMany({
    where: {
      providerId,
      id: excludeId ? { not: excludeId } : undefined,
      startUtc: { lt: window.end },
      endUtc: { gt: window.start },
      OR: [{ status: "CONFIRMADO" }, { status: "HOLD", holdExpiresAt: { gt: now } }],
    },
    select: { startUtc: true, endUtc: true },
  });
  return rows.map((r) => ({ start: r.startUtc, end: r.endUtc }));
}

// Cache curto da agenda do Google: evita uma chamada ao Google a cada visita.
// A reserva sempre consulta o Google de novo, então o cache não causa conflito.
const busyCache = new Map<string, { at: number; busy: Interval[] }>();
const BUSY_CACHE_MS = 30_000;

async function cachedGoogleBusy(providerId: string, window: Interval): Promise<Interval[]> {
  const key = `${providerId}|${window.start.toISOString()}|${window.end.toISOString()}`;
  const hit = busyCache.get(key);
  if (hit && Date.now() - hit.at < BUSY_CACHE_MS) return hit.busy;
  const busy = await getBusy(providerId, window);
  if (busyCache.size > 50) busyCache.clear();
  busyCache.set(key, { at: Date.now(), busy });
  return busy;
}

export async function availableSlots(providerId: string, tipo: Tipo, now = new Date()): Promise<Date[]> {
  const candidates = candidateSlots(now, tipo);
  const window = slotsWindow(candidates);
  if (!window) return [];
  const [google, db] = await Promise.all([cachedGoogleBusy(providerId, window), dbBusy(providerId, window, now)]);
  return removeBusy(candidates, [...google, ...db]);
}

export class TooManyRequestsError extends Error {}

/**
 * Anti-abuso: impede que alguém bloqueie a agenda reservando vários horários
 * sem pagar. Limita reservas ativas por pessoa e reservas por hora por conexão.
 */
async function checkAbuse(input: { email: string; telefone: string; clientHash: string | null }, now: Date) {
  const active = await prisma.appointment.count({
    where: {
      status: "HOLD",
      holdExpiresAt: { gt: now },
      OR: [
        { userEmail: input.email },
        { userPhone: input.telefone },
        ...(input.clientHash ? [{ clientHash: input.clientHash }] : []),
      ],
    },
  });
  if (active >= 2) {
    throw new TooManyRequestsError(
      "Você já tem um horário reservado aguardando pagamento. Conclua o pagamento ou aguarde 15 minutos para escolher outro."
    );
  }
  if (input.clientHash) {
    const lastHour = await prisma.appointment.count({
      where: { clientHash: input.clientHash, createdAt: { gt: new Date(now.getTime() - 3600_000) } },
    });
    if (lastHour >= 6) throw new TooManyRequestsError("Muitas tentativas. Tente novamente mais tarde.");
  }
}

export class SlotUnavailableError extends Error {
  constructor() {
    super("Este horário acabou de ser ocupado. Escolha outro, por favor.");
  }
}

export type ReserveInput = {
  providerId: string;
  tipo: Tipo;
  start: Date;
  nome: string;
  email: string;
  telefone: string;
  priceCents: number;
  clientHash: string | null;
};

/**
 * Reserva o horário por HOLD_MINUTES enquanto o paciente paga.
 * Confere as regras, a agenda do Google e o banco, numa transação serializável
 * para que duas pessoas não reservem o mesmo horário.
 */
export async function reserveSlot(input: ReserveInput, now = new Date()) {
  const valid = candidateSlots(now, input.tipo).some((s) => s.getTime() === input.start.getTime());
  if (!valid) throw new SlotUnavailableError();
  await checkAbuse(input, now);

  const interval = { start: input.start, end: sessionEnd(input.start) };
  const google = await getBusy(input.providerId, interval);
  if (removeBusy([input.start], google).length === 0) throw new SlotUnavailableError();

  const holdExpiresAt = new Date(now.getTime() + HOLD_MINUTES * 60 * 1000);
  try {
    return await prisma.$transaction(
      async (tx) => {
        const clash = await tx.appointment.count({
          where: {
            providerId: input.providerId,
            startUtc: { lt: interval.end },
            endUtc: { gt: interval.start },
            OR: [{ status: "CONFIRMADO" }, { status: "HOLD", holdExpiresAt: { gt: now } }],
          },
        });
        if (clash > 0) throw new SlotUnavailableError();
        return tx.appointment.create({
          data: {
            providerId: input.providerId,
            userName: input.nome,
            userEmail: input.email,
            userPhone: input.telefone,
            tipo: input.tipo,
            startUtc: interval.start,
            endUtc: interval.end,
            status: "HOLD",
            priceCents: input.priceCents,
            holdExpiresAt,
            clientHash: input.clientHash,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  } catch (e) {
    // Conflito de serialização = outra reserva simultânea no mesmo horário.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") throw new SlotUnavailableError();
    throw e;
  }
}

export type ConfirmResult =
  | "confirmado"
  | "ja_confirmado"
  | "pendente"
  | "conflito"
  | "valor_incorreto"
  | "cancelado"
  | "nao_encontrado";

/**
 * Processa um pagamento lido da API do Mercado Pago. Idempotente: pode ser
 * chamada várias vezes para o mesmo pagamento (o Mercado Pago reenvia avisos).
 */
export async function handlePayment(payment: MpPayment, baseUrl: string, now = new Date()): Promise<ConfirmResult> {
  const id = payment.external_reference;
  if (!id) return "nao_encontrado";
  const appt = await prisma.appointment.findUnique({ where: { id } });
  if (!appt) return "nao_encontrado";

  if (payment.status !== "approved") return "pendente";
  if (appt.status === "CONFIRMADO") {
    if (!appt.googleEventId || !appt.emailSentAt) await finalizeConfirmed(appt.id, baseUrl);
    return "ja_confirmado";
  }

  const paidCents = Math.round(Number(payment.transaction_amount) * 100);
  if (payment.currency_id !== "BRL" || appt.priceCents == null || paidCents < appt.priceCents) {
    await prisma.appointment.update({
      where: { id },
      data: { note: `Pagamento ${payment.id} com valor incorreto (${payment.transaction_amount} ${payment.currency_id}). Verificar.` },
    });
    return "valor_incorreto";
  }

  if (appt.status === "CANCELADO") {
    await prisma.appointment.update({
      where: { id },
      data: { mpPaymentId: String(payment.id), note: "Pago depois de cancelado: REEMBOLSAR no Mercado Pago." },
    });
    return "cancelado";
  }

  // Reserva vencida: confirma se o horário continua livre; senão, marca para reembolso.
  const window = { start: appt.startUtc, end: appt.endUtc };
  const stillFree =
    (await dbBusy(appt.providerId, window, now, appt.id)).length === 0 &&
    (await getBusy(appt.providerId, window)
      .then((b) => removeBusy([appt.startUtc], b).length === 1)
      // Se o Google estiver fora do ar, confirma: o paciente já pagou.
      .catch(() => true));
  if (!stillFree) {
    await prisma.appointment.update({
      where: { id },
      data: {
        status: "CANCELADO",
        mpPaymentId: String(payment.id),
        paidAt: now,
        note: "Pagamento chegou depois de o horário ser ocupado: REEMBOLSAR e remarcar com o paciente.",
      },
    });
    return "conflito";
  }

  const updated = await prisma.appointment.updateMany({
    where: { id, status: "HOLD" },
    data: {
      status: "CONFIRMADO",
      mpPaymentId: String(payment.id),
      paidAt: now,
      holdExpiresAt: null,
      manageToken: randomBytes(24).toString("base64url"),
    },
  });
  if (updated.count === 0) return "ja_confirmado";

  await finalizeConfirmed(id, baseUrl);
  return "confirmado";
}

export function manageUrl(baseUrl: string, token: string): string {
  return `${baseUrl}/alterar/${token}`;
}

/**
 * Depois de confirmada: cria o evento no Google Agenda e manda o e-mail de
 * confirmação com o link para alterar. Cada etapa roda uma vez só.
 */
export async function finalizeConfirmed(appointmentId: string, baseUrl: string): Promise<void> {
  await syncToCalendar(appointmentId);
  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!appt || appt.status !== "CONFIRMADO" || appt.emailSentAt) return;
  const token = appt.manageToken ?? randomBytes(24).toString("base64url");
  try {
    await sendGmail(
      appt.providerId,
      confirmationEmail({
        to: appt.userEmail,
        nome: appt.userName,
        tipo: appt.tipo,
        start: appt.startUtc,
        meetLink: appt.meetLink,
        manageUrl: manageUrl(baseUrl, token),
        alterada: false,
      })
    );
    await prisma.appointment.update({ where: { id: appt.id }, data: { emailSentAt: new Date(), manageToken: token } });
  } catch (e) {
    console.error("Falha ao enviar e-mail de confirmação:", e);
    await prisma.appointment.update({
      where: { id: appt.id },
      data: {
        manageToken: token,
        note: (appt.note ? appt.note + " " : "") + "O e-mail de confirmação não foi enviado. Use 'Sincronizar' no painel.",
      },
    });
  }
}

/** Cria o evento no Google Agenda para uma consulta confirmada. */
export async function syncToCalendar(appointmentId: string): Promise<boolean> {
  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!appt || appt.status !== "CONFIRMADO") return false;
  if (appt.googleEventId) return true;
  try {
    const ev = await createCalendarEvent(appt.providerId, {
      appointmentId: appt.id,
      tipo: appt.tipo,
      start: appt.startUtc,
      nome: appt.userName,
      email: appt.userEmail,
      telefone: appt.userPhone,
    });
    await prisma.appointment.update({
      where: { id: appt.id },
      data: { googleEventId: ev.eventId, meetLink: ev.meetLink, note: null },
    });
    return true;
  } catch (e) {
    console.error("Falha ao criar evento no Google:", e);
    await prisma.appointment.update({
      where: { id: appt.id },
      data: { note: "Pago, mas o evento não foi criado no Google Agenda. Use 'Sincronizar' no painel." },
    });
    return false;
  }
}

// ---------- Alteração pelo paciente ----------

export class ChangeNotAllowedError extends Error {}

export async function findByToken(token: string) {
  if (!token || token.length < 20) return null;
  return prisma.appointment.findUnique({ where: { manageToken: token } });
}

/** Pode alterar se a consulta está confirmada e ainda não passou das 10h do dia dela. */
export function canChange(appt: { status: string; startUtc: Date }, now = new Date()): boolean {
  return appt.status === "CONFIRMADO" && now < cutoffFor(appt.startUtc);
}

/** Muda a consulta para outro horário livre da mesma modalidade. */
export async function rescheduleAppointment(token: string, newStart: Date, baseUrl: string, now = new Date()) {
  const appt = await findByToken(token);
  if (!appt) throw new ChangeNotAllowedError("Consulta não encontrada.");
  if (!canChange(appt, now)) {
    throw new ChangeNotAllowedError("O prazo para alterar esta consulta terminou (10h do dia da consulta).");
  }
  if (newStart.getTime() === appt.startUtc.getTime()) throw new ChangeNotAllowedError("Esse já é o horário atual.");

  const valid = candidateSlots(now, appt.tipo).some((s) => s.getTime() === newStart.getTime());
  if (!valid) throw new SlotUnavailableError();
  const interval = { start: newStart, end: sessionEnd(newStart) };
  const google = await getBusy(appt.providerId, interval);
  if (removeBusy([newStart], google).length === 0) throw new SlotUnavailableError();

  try {
    await prisma.$transaction(
      async (tx) => {
        const clash = await tx.appointment.count({
          where: {
            providerId: appt.providerId,
            id: { not: appt.id },
            startUtc: { lt: interval.end },
            endUtc: { gt: interval.start },
            OR: [{ status: "CONFIRMADO" }, { status: "HOLD", holdExpiresAt: { gt: now } }],
          },
        });
        if (clash > 0) throw new SlotUnavailableError();
        await tx.appointment.update({
          where: { id: appt.id },
          data: { startUtc: interval.start, endUtc: interval.end, rescheduledAt: now },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") throw new SlotUnavailableError();
    throw e;
  }

  // Agenda e e-mail: se falharem, a consulta já está no novo horário; o painel mostra o aviso.
  const problems: string[] = [];
  if (appt.googleEventId) {
    await moveCalendarEvent(appt.providerId, appt.googleEventId, newStart).catch((e) => {
      console.error("Falha ao mover evento:", e);
      problems.push("Remarcada pelo paciente, mas o evento NÃO foi movido no Google Agenda. Ajuste manualmente.");
    });
  }
  await sendGmail(
    appt.providerId,
    confirmationEmail({
      to: appt.userEmail,
      nome: appt.userName,
      tipo: appt.tipo,
      start: newStart,
      meetLink: appt.meetLink,
      manageUrl: manageUrl(baseUrl, token),
      alterada: true,
    })
  ).catch((e) => {
    console.error("Falha ao enviar e-mail de alteração:", e);
    problems.push("O e-mail de alteração não foi enviado ao paciente.");
  });
  if (problems.length) {
    await prisma.appointment.update({ where: { id: appt.id }, data: { note: problems.join(" ") } });
  }
  return { start: newStart };
}

export function appointmentTitle(tipo: Tipo): string {
  return `Sessão de psicoterapia (${TIPO_LABEL[tipo]}) – 50 min`;
}
