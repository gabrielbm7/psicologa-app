// Integração com o Google Agenda da psicóloga.
import { createHash } from "crypto";
import { prisma } from "./prisma";
import { SESSION_MINUTES, TZ, TIPO_LABEL, ENDERECO_CONSULTORIO, type Tipo } from "./config";
import type { Interval } from "./slots";

// Bases configuráveis só para testes locais; em produção use os padrões.
const OAUTH_BASE = process.env.GOOGLE_OAUTH_BASE || "https://oauth2.googleapis.com";
const CALENDAR_BASE = process.env.GOOGLE_CALENDAR_BASE || "https://www.googleapis.com/calendar/v3";
const USERINFO_URL = process.env.GOOGLE_USERINFO_URL || "https://openidconnect.googleapis.com/v1/userinfo";
const GMAIL_BASE = process.env.GMAIL_BASE || "https://gmail.googleapis.com/gmail/v1";

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
  // Enviar a confirmação ao paciente pelo Gmail da própria psicóloga.
  "https://www.googleapis.com/auth/gmail.send",
];

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} não configurada.`);
  return v;
}

export function makeAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: env("GOOGLE_REDIRECT_URI"),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES.join(" "),
    state,
  });
  // GOOGLE_AUTH_URL só é usado em testes locais com simulador.
  return `${process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth"}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
};

async function tokenRequest(body: URLSearchParams): Promise<TokenResponse> {
  const resp = await fetch(`${OAUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!resp.ok) throw new Error(`Google recusou o token (${resp.status}): ${await resp.text()}`);
  return (await resp.json()) as TokenResponse;
}

/**
 * Conclui a conexão da conta Google: troca o code por tokens, identifica o
 * e-mail da conta e grava tudo. Cria a psicóloga no banco se ainda não existir.
 * Retorna o id da psicóloga.
 */
export async function connectGoogleAccount(code: string): Promise<string> {
  const data = await tokenRequest(
    new URLSearchParams({
      code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: env("GOOGLE_REDIRECT_URI"),
      grant_type: "authorization_code",
    })
  );

  const infoRes = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${data.access_token}` },
  });
  if (!infoRes.ok) throw new Error("Não foi possível ler o e-mail da conta Google.");
  const info = (await infoRes.json()) as { email?: string; name?: string };
  if (!info.email) throw new Error("A conta Google não informou um e-mail.");

  const provider = await getProvider();
  const providerId = provider
    ? provider.id
    : (
        await prisma.user.create({
          data: { email: info.email, name: info.name || process.env.NEXT_PUBLIC_NOME_PROFISSIONAL || info.email },
        })
      ).id;

  const prev = await prisma.googleAuth.findUnique({ where: { providerId } });
  const refreshToken = data.refresh_token ?? prev?.refreshToken;
  if (!refreshToken) {
    throw new Error("O Google não enviou o refresh token. Remova o acesso do app na conta Google e conecte de novo.");
  }
  const fields = {
    accessToken: data.access_token,
    refreshToken,
    expiryDate: new Date(Date.now() + (data.expires_in ?? 3600) * 1000),
    scope: data.scope ?? null,
    tokenType: data.token_type ?? null,
  };
  await prisma.googleAuth.upsert({
    where: { providerId },
    update: fields,
    create: { providerId, ...fields },
  });
  return providerId;
}

/** A psicóloga do site: PROVIDER_ID, se definido, senão o primeiro usuário. */
export async function getProvider() {
  const id = process.env.PROVIDER_ID;
  if (id) return prisma.user.findUnique({ where: { id } });
  return prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
}

export async function getValidAccessToken(providerId: string): Promise<string> {
  const auth = await prisma.googleAuth.findUnique({ where: { providerId } });
  if (!auth) throw new Error("A agenda do Google ainda não foi conectada.");

  if (auth.accessToken && auth.expiryDate.getTime() - 60_000 > Date.now()) {
    return auth.accessToken;
  }
  if (!auth.refreshToken) throw new Error("Conexão com o Google expirada. Conecte de novo em /admin.");

  const data = await tokenRequest(
    new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      grant_type: "refresh_token",
      refresh_token: auth.refreshToken,
    })
  );
  await prisma.googleAuth.update({
    where: { providerId },
    data: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? auth.refreshToken,
      expiryDate: new Date(Date.now() + (data.expires_in ?? 3600) * 1000),
    },
  });
  return data.access_token;
}

async function calendarFetch(providerId: string, path: string, init: RequestInit = {}) {
  const token = await getValidAccessToken(providerId);
  return fetch(`${CALENDAR_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

/** Intervalos ocupados na agenda principal da psicóloga. */
export async function getBusy(providerId: string, window: Interval): Promise<Interval[]> {
  const res = await calendarFetch(providerId, "/freeBusy", {
    method: "POST",
    body: JSON.stringify({
      timeMin: window.start.toISOString(),
      timeMax: window.end.toISOString(),
      timeZone: TZ,
      items: [{ id: "primary" }],
    }),
  });
  if (!res.ok) throw new Error(`Google FreeBusy falhou (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as {
    calendars?: { primary?: { busy?: { start: string; end: string }[]; errors?: unknown[] } };
  };
  const cal = data.calendars?.primary;
  if (!cal || cal.errors?.length) throw new Error("Google FreeBusy não retornou a agenda principal.");
  return (cal.busy || []).map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
}

/** Id de evento determinístico (base32hex), para criar o evento uma vez só. */
export function eventIdFor(appointmentId: string): string {
  return "psi" + createHash("sha256").update(appointmentId).digest("hex").slice(0, 40);
}

export type EventInput = {
  appointmentId: string;
  tipo: Tipo;
  start: Date;
  nome: string;
  email: string;
  telefone?: string | null;
};

/**
 * Cria a consulta na agenda e envia o convite ao paciente.
 * Idempotente: se o evento já existe, retorna os dados dele.
 */
export async function createCalendarEvent(
  providerId: string,
  input: EventInput
): Promise<{ eventId: string; meetLink: string | null }> {
  const eventId = eventIdFor(input.appointmentId);
  const end = new Date(input.start.getTime() + SESSION_MINUTES * 60 * 1000);
  const body: Record<string, unknown> = {
    id: eventId,
    summary: `Consulta (${TIPO_LABEL[input.tipo]}) – ${input.nome}`,
    description: [
      `Paciente: ${input.nome}`,
      `E-mail: ${input.email}`,
      input.telefone ? `WhatsApp: ${input.telefone}` : null,
      `Modalidade: ${TIPO_LABEL[input.tipo]}`,
      "Agendado e pago pelo site.",
    ]
      .filter(Boolean)
      .join("\n"),
    start: { dateTime: input.start.toISOString(), timeZone: TZ },
    end: { dateTime: end.toISOString(), timeZone: TZ },
    attendees: [{ email: input.email, displayName: input.nome }],
    reminders: { useDefault: true },
  };
  if (input.tipo === "ONLINE") {
    body.conferenceData = {
      createRequest: { requestId: eventId, conferenceSolutionKey: { type: "hangoutsMeet" } },
    };
  } else if (ENDERECO_CONSULTORIO) {
    body.location = ENDERECO_CONSULTORIO;
  }

  const res = await calendarFetch(
    providerId,
    "/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
    { method: "POST", body: JSON.stringify(body) }
  );

  if (res.status === 409) {
    const existing = await calendarFetch(providerId, `/calendars/primary/events/${eventId}`);
    if (!existing.ok) throw new Error(`Evento já existe mas não foi possível lê-lo (${existing.status}).`);
    const ev = (await existing.json()) as { hangoutLink?: string };
    return { eventId, meetLink: ev.hangoutLink ?? null };
  }
  if (!res.ok) throw new Error(`Google não criou o evento (${res.status}): ${await res.text()}`);
  const ev = (await res.json()) as { id: string; hangoutLink?: string };
  return { eventId: ev.id, meetLink: ev.hangoutLink ?? null };
}

/** Muda o horário do evento e avisa o paciente pelo Google Agenda. */
export async function moveCalendarEvent(providerId: string, eventId: string, start: Date): Promise<void> {
  const end = new Date(start.getTime() + SESSION_MINUTES * 60 * 1000);
  const res = await calendarFetch(
    providerId,
    `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
    {
      method: "PATCH",
      body: JSON.stringify({
        start: { dateTime: start.toISOString(), timeZone: TZ },
        end: { dateTime: end.toISOString(), timeZone: TZ },
      }),
    }
  );
  if (!res.ok) throw new Error(`Google não alterou o evento (${res.status}): ${await res.text()}`);
}

/** Cabeçalho MIME com acentos (RFC 2047). */
function mimeWord(s: string): string {
  return /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;
}

export type Email = { to: string; subject: string; text: string; html: string };

/** Envia um e-mail pela conta Gmail conectada (a da psicóloga). */
export async function sendGmail(providerId: string, email: Email): Promise<void> {
  const boundary = "b" + createHash("sha256").update(email.subject + Date.now()).digest("hex").slice(0, 24);
  const fromName = process.env.NEXT_PUBLIC_NOME_PROFISSIONAL;
  const provider = await prisma.user.findUnique({ where: { id: providerId } });
  const from = provider ? (fromName ? `${mimeWord(fromName)} <${provider.email}>` : provider.email) : undefined;
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
  const raw = [
    ...(from ? [`From: ${from}`] : []),
    `To: ${email.to}`,
    `Subject: ${mimeWord(email.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(email.text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(email.html),
    `--${boundary}--`,
    "",
  ].join("\r\n");

  const token = await getValidAccessToken(providerId);
  const res = await fetch(`${GMAIL_BASE}/users/me/messages/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(raw, "utf8").toString("base64url") }),
  });
  if (!res.ok) throw new Error(`Gmail não enviou o e-mail (${res.status}): ${await res.text()}`);
}
