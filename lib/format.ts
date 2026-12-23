import { TZ } from "./config";

const dayFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/** "segunda-feira, 5 de janeiro" */
export function formatDay(d: Date): string {
  return dayFmt.format(d);
}

/** "13:00" */
export function formatTime(d: Date): string {
  return timeFmt.format(d);
}

/** "segunda-feira, 5 de janeiro, às 13:00" */
export function formatDateTime(d: Date): string {
  return `${formatDay(d)}, às ${formatTime(d)}`;
}
