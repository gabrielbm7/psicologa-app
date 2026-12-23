import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { eventIdFor } from "@/lib/google";

const secret = "segredo-de-teste";

function sign(dataId: string, requestId: string, ts: string) {
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  return createHmac("sha256", secret).update(manifest).digest("hex");
}

describe("assinatura do webhook do Mercado Pago", () => {
  it("aceita assinatura correta", () => {
    const v1 = sign("123456", "req-1", "1700000000");
    expect(
      verifyWebhookSignature({ secret, xSignature: `ts=1700000000,v1=${v1}`, xRequestId: "req-1", dataId: "123456" })
    ).toBe(true);
  });

  it("rejeita assinatura de outro pagamento", () => {
    const v1 = sign("999", "req-1", "1700000000");
    expect(
      verifyWebhookSignature({ secret, xSignature: `ts=1700000000,v1=${v1}`, xRequestId: "req-1", dataId: "123456" })
    ).toBe(false);
  });

  it("rejeita sem cabeçalho", () => {
    expect(verifyWebhookSignature({ secret, xSignature: null, xRequestId: "req-1", dataId: "1" })).toBe(false);
  });
});

describe("id do evento no Google", () => {
  it("é determinístico e só usa caracteres aceitos (base32hex)", () => {
    const id = eventIdFor("cmabc123xyz");
    expect(id).toBe(eventIdFor("cmabc123xyz"));
    expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
    expect(eventIdFor("outro")).not.toBe(id);
  });
});
