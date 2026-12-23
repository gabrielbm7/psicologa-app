// Acesso da área da psicóloga (/admin) e assinatura do "state" do OAuth.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "psi_admin";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

function secret(): string {
  const key = process.env.ADMIN_KEY;
  if (!key || key.length < 12) {
    throw new Error("ADMIN_KEY não configurada (mínimo 12 caracteres).");
  }
  return key;
}

function hmac(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkAdminKey(input: string): boolean {
  return safeEqual(hmac(`key:${input}`), hmac(`key:${secret()}`));
}

/** Valor do cookie de sessão: derivado da chave, não a própria chave. */
function sessionToken(): string {
  return hmac("admin-session-v1");
}

export async function setAdminCookie() {
  (await cookies()).set(ADMIN_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

export async function clearAdminCookie() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  if (!process.env.ADMIN_KEY) return false;
  const v = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!v && safeEqual(v, sessionToken());
}

/** State do OAuth assinado e com validade de 10 minutos (evita CSRF). */
export function makeOAuthState(): string {
  const payload = `${Date.now()}.${randomBytes(12).toString("hex")}`;
  return `${payload}.${hmac(`oauth:${payload}`)}`;
}

export function verifyOAuthState(state: string): boolean {
  const parts = state.split(".");
  if (parts.length !== 3) return false;
  const [ts, nonce, sig] = parts;
  const payload = `${ts}.${nonce}`;
  if (!safeEqual(sig, hmac(`oauth:${payload}`))) return false;
  const age = Date.now() - Number(ts);
  return Number.isFinite(age) && age >= 0 && age < 10 * 60 * 1000;
}
