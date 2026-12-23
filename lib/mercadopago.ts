// Pagamento via Mercado Pago (Checkout Pro: Pix e cartão).
import { createHmac } from "crypto";
import { safeEqualHex } from "./crypto-utils";

const MP_BASE = process.env.MP_API_BASE || "https://api.mercadopago.com";

function token(): string {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new Error("MP_ACCESS_TOKEN não configurado.");
  return t;
}

export type PreferenceInput = {
  appointmentId: string;
  title: string;
  priceCents: number;
  payerName: string;
  payerEmail: string;
  expiresAt: Date;
  baseUrl: string;
};

export async function createPreference(input: PreferenceInput): Promise<{ id: string; checkoutUrl: string }> {
  const returnUrl = `${input.baseUrl}/agendamento/${input.appointmentId}`;
  const res = await fetch(`${MP_BASE}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": `pref-${input.appointmentId}`,
    },
    body: JSON.stringify({
      items: [
        {
          id: input.appointmentId,
          title: input.title,
          quantity: 1,
          unit_price: input.priceCents / 100,
          currency_id: "BRL",
        },
      ],
      payer: { name: input.payerName, email: input.payerEmail },
      external_reference: input.appointmentId,
      notification_url: `${input.baseUrl}/api/webhooks/mercadopago`,
      back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
      auto_return: "approved",
      // O link de pagamento e o Pix vencem junto com a reserva do horário.
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: input.expiresAt.toISOString(),
      date_of_expiration: input.expiresAt.toISOString(),
      // Sem boleto: compensa em dias e o horário não pode ficar preso.
      payment_methods: { excluded_payment_types: [{ id: "ticket" }], installments: 1 },
    }),
  });
  if (!res.ok) throw new Error(`Mercado Pago recusou a cobrança (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as { id: string; init_point: string; sandbox_init_point?: string };
  const useSandbox = process.env.MP_SANDBOX === "1";
  return { id: data.id, checkoutUrl: (useSandbox && data.sandbox_init_point) || data.init_point };
}

export type MpPayment = {
  id: number | string;
  status: string; // approved, pending, in_process, rejected, cancelled, refunded...
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
};

/** Busca o pagamento direto na API: a fonte da verdade, não o corpo do webhook. */
export async function getPayment(id: string): Promise<MpPayment> {
  const res = await fetch(`${MP_BASE}/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`Mercado Pago: pagamento ${id} não encontrado (${res.status}).`);
  return (await res.json()) as MpPayment;
}

/**
 * Verifica o cabeçalho x-signature das notificações do Mercado Pago.
 * Manifesto: "id:{data.id};request-id:{x-request-id};ts:{ts};" com HMAC-SHA256.
 */
export function verifyWebhookSignature(params: {
  secret: string;
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
}): boolean {
  const { secret, xSignature, xRequestId, dataId } = params;
  if (!xSignature) return false;
  const parts = Object.fromEntries(
    xSignature.split(",").map((p) => {
      const [k, ...v] = p.split("=");
      return [k.trim(), v.join("=").trim()];
    })
  );
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;

  let manifest = "";
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqualHex(expected, v1);
}
