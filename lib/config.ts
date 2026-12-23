// Regras de agendamento. Horários sempre no fuso de São Paulo.
// O Brasil não tem horário de verão desde 2019, então o fuso é fixo em -03:00.

export type Tipo = "ONLINE" | "PRESENCIAL";

export const TZ = "America/Sao_Paulo";
export const TZ_OFFSET = "-03:00";

export const SESSION_MINUTES = 50;
/** Quanto tempo o horário fica reservado enquanto o paciente paga. */
export const HOLD_MINUTES = 15;
/**
 * Prazo para marcar e para alterar: até as 10h (Brasília) do dia da consulta.
 * Ex.: uma consulta de quarta às 15h pode ser marcada ou alterada até quarta às 10h.
 */
export const CUTOFF_HOUR = 10;
/** Quantos dias úteis à frente aparecem para agendamento (3 semanas). */
export const BUSINESS_DAYS_AHEAD = 15;

/** Horários de início (hora cheia, horário de Brasília), de segunda a sexta. */
export const START_HOURS: Record<Tipo, number[]> = {
  PRESENCIAL: [13, 14, 15, 16, 17],
  ONLINE: [13, 14, 15, 16, 17, 19],
};

export const TIPO_LABEL: Record<Tipo, string> = {
  ONLINE: "Online",
  PRESENCIAL: "Presencial",
};

export function parseTipo(v: string | null | undefined): Tipo | null {
  const t = (v || "").toUpperCase();
  return t === "ONLINE" || t === "PRESENCIAL" ? t : null;
}

/** Converte "200", "200,00" ou "200.00" (reais) em centavos. */
export function parseReais(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number(v.trim().replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

/**
 * Preço da sessão em centavos. Usa PRECO_ONLINE / PRECO_PRESENCIAL se
 * definidos; senão PRECO_SESSAO. Retorna null se nada estiver configurado.
 */
export function priceCents(tipo: Tipo): number | null {
  const specific = tipo === "ONLINE" ? process.env.PRECO_ONLINE : process.env.PRECO_PRESENCIAL;
  return parseReais(specific) ?? parseReais(process.env.PRECO_SESSAO);
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export const NOME_PROFISSIONAL = process.env.NEXT_PUBLIC_NOME_PROFISSIONAL || "";
export const CONTATO_EMAIL = process.env.CONTATO_EMAIL || "";
export const ENDERECO_CONSULTORIO = process.env.ENDERECO_CONSULTORIO || "";

/** URL pública do site (sem barra no final). Necessária para o Mercado Pago. */
export function appUrl(fallbackOrigin: string): string {
  return (process.env.APP_URL || fallbackOrigin).replace(/\/+$/, "");
}
