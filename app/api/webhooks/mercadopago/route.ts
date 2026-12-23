import { NextRequest, NextResponse } from "next/server";
import { handlePayment } from "@/lib/booking";
import { appUrl } from "@/lib/config";
import { getPayment, verifyWebhookSignature } from "@/lib/mercadopago";

export const dynamic = "force-dynamic";

// Notificações do Mercado Pago. O corpo não é confiável: o pagamento é sempre
// buscado direto na API do Mercado Pago antes de confirmar qualquer coisa.
export async function POST(req: NextRequest) {
  const qs = req.nextUrl.searchParams;
  let body: { type?: string; topic?: string; action?: string; data?: { id?: string | number } } = {};
  try {
    body = await req.json();
  } catch {
    // Alguns avisos antigos (IPN) vêm sem corpo, só com query string.
  }

  const type = body.type || body.topic || qs.get("type") || qs.get("topic");
  const dataId = String(qs.get("data.id") ?? body.data?.id ?? qs.get("id") ?? "");
  if (type !== "payment" || !dataId) return NextResponse.json({ ignored: true });

  const secret = process.env.MP_WEBHOOK_SECRET;
  if (secret) {
    const ok = verifyWebhookSignature({
      secret,
      xSignature: req.headers.get("x-signature"),
      xRequestId: req.headers.get("x-request-id"),
      dataId: qs.get("data.id") ?? dataId,
    });
    if (!ok) return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });
  }

  try {
    const payment = await getPayment(dataId);
    const result = await handlePayment(payment, appUrl(req.nextUrl.origin));
    return NextResponse.json({ result });
  } catch (e) {
    console.error("Erro no webhook do Mercado Pago:", e);
    // 500 faz o Mercado Pago tentar de novo mais tarde.
    return NextResponse.json({ error: "erro temporário" }, { status: 500 });
  }
}
