// Cálculo dos horários disponíveis. Funções puras: não acessam rede nem banco.
import {
  BUSINESS_DAYS_AHEAD,
  CUTOFF_HOUR,
  SESSION_MINUTES,
  START_HOURS,
  TZ,
  TZ_OFFSET,
  type Tipo,
} from "./config";

export type Interval = { start: Date; end: Date };

const pad = (n: number) => String(n).padStart(2, "0");

/** Data civil ("YYYY-MM-DD") em São Paulo para um instante. */
export function ymdInSaoPaulo(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Instante UTC correspondente a "YYYY-MM-DD" + hora local de São Paulo. */
export function saoPauloToUtc(ymd: string, hour: number, minute = 0): Date {
  return new Date(`${ymd}T${pad(hour)}:${pad(minute)}:00${TZ_OFFSET}`);
}

/** ISO com offset de São Paulo, ex.: 2026-01-05T13:00:00-03:00 */
export function toSaoPauloIso(d: Date): string {
  const local = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:00${TZ_OFFSET}`
  );
}

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function isWeekday(ymd: string): boolean {
  const [y, m, d] = ymd.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd >= 1 && wd <= 5;
}

/** Próximos N dias úteis (seg–sex) a partir de hoje, em São Paulo. */
export function businessDays(now: Date, count = BUSINESS_DAYS_AHEAD): string[] {
  const out: string[] = [];
  let ymd = ymdInSaoPaulo(now);
  while (out.length < count) {
    if (isWeekday(ymd)) out.push(ymd);
    ymd = addDays(ymd, 1);
  }
  return out;
}

export function sessionEnd(start: Date): Date {
  return new Date(start.getTime() + SESSION_MINUTES * 60 * 1000);
}

/** Prazo para marcar ou alterar uma consulta: 10h (Brasília) do dia dela. */
export function cutoffFor(start: Date): Date {
  return saoPauloToUtc(ymdInSaoPaulo(start), CUTOFF_HOUR);
}

/** Todos os horários possíveis pelas regras, antes de descontar a agenda. */
export function candidateSlots(now: Date, tipo: Tipo): Date[] {
  const out: Date[] = [];
  for (const ymd of businessDays(now)) {
    if (now >= saoPauloToUtc(ymd, CUTOFF_HOUR)) continue; // passou das 10h desse dia
    for (const h of START_HOURS[tipo]) out.push(saoPauloToUtc(ymd, h));
  }
  return out;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Remove os horários que colidem com algum intervalo ocupado. */
export function removeBusy(slots: Date[], busy: Interval[]): Date[] {
  return slots.filter((start) => {
    const slot = { start, end: sessionEnd(start) };
    return !busy.some((b) => overlaps(slot, b));
  });
}

/** Janela total coberta pelos candidatos (para consultar a agenda de uma vez). */
export function slotsWindow(slots: Date[]): Interval | null {
  if (slots.length === 0) return null;
  return { start: slots[0], end: sessionEnd(slots[slots.length - 1]) };
}
