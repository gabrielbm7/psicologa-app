import { describe, expect, it } from "vitest";
import { businessDays, candidateSlots, cutoffFor, removeBusy, saoPauloToUtc, toSaoPauloIso, ymdInSaoPaulo } from "@/lib/slots";
import { parseReais } from "@/lib/config";

// Sexta-feira, 2 de janeiro de 2026, 10:00 em São Paulo (13:00 UTC).
const NOW = new Date("2026-01-02T13:00:00Z");

describe("fuso de São Paulo", () => {
  it("converte hora local em UTC (+3h)", () => {
    expect(saoPauloToUtc("2026-01-05", 13).toISOString()).toBe("2026-01-05T16:00:00.000Z");
  });
  it("formata com offset -03:00", () => {
    expect(toSaoPauloIso(new Date("2026-01-05T16:00:00Z"))).toBe("2026-01-05T13:00:00-03:00");
  });
  it("usa a data civil de São Paulo perto da meia-noite UTC", () => {
    // 23:30 de domingo em SP = 02:30 UTC de segunda
    expect(ymdInSaoPaulo(new Date("2026-01-05T02:30:00Z"))).toBe("2026-01-04");
  });
});

describe("dias úteis", () => {
  it("lista 15 dias de segunda a sexta, a partir de hoje", () => {
    const days = businessDays(NOW);
    expect(days).toHaveLength(15);
    expect(days[0]).toBe("2026-01-02");
    expect(days[1]).toBe("2026-01-05"); // pula sábado e domingo
    for (const d of days) {
      const wd = new Date(d + "T12:00:00Z").getUTCDay();
      expect(wd).toBeGreaterThanOrEqual(1);
      expect(wd).toBeLessThanOrEqual(5);
    }
  });
});

describe("horários candidatos", () => {
  it("às 10h em ponto, o próprio dia já não pode ser marcado", () => {
    const slots = candidateSlots(NOW, "PRESENCIAL"); // sexta 10:00
    expect(toSaoPauloIso(slots[0])).toBe("2026-01-05T13:00:00-03:00");
  });

  it("antes das 10h, o próprio dia pode ser marcado", () => {
    const cedo = new Date("2026-01-02T12:59:00Z"); // sexta 09:59 em SP
    expect(toSaoPauloIso(candidateSlots(cedo, "PRESENCIAL")[0])).toBe("2026-01-02T13:00:00-03:00");
  });

  it("prazo de alteração é 10h do dia da consulta", () => {
    expect(cutoffFor(saoPauloToUtc("2026-01-07", 19)).toISOString()).toBe("2026-01-07T13:00:00.000Z");
  });

  it("presencial: 13h às 17h, sem 19h", () => {
    const times = new Set(candidateSlots(NOW, "PRESENCIAL").map((s) => toSaoPauloIso(s).slice(11, 16)));
    expect([...times].sort()).toEqual(["13:00", "14:00", "15:00", "16:00", "17:00"]);
  });

  it("online: inclui 19h", () => {
    const times = new Set(candidateSlots(NOW, "ONLINE").map((s) => toSaoPauloIso(s).slice(11, 16)));
    expect([...times].sort()).toEqual(["13:00", "14:00", "15:00", "16:00", "17:00", "19:00"]);
  });

  it("nunca cai em fim de semana", () => {
    for (const s of candidateSlots(NOW, "ONLINE")) {
      const wd = new Date(toSaoPauloIso(s).slice(0, 10) + "T12:00:00Z").getUTCDay();
      expect([0, 6]).not.toContain(wd);
    }
  });
});

describe("conflitos com a agenda", () => {
  const a = saoPauloToUtc("2026-01-05", 13);
  const b = saoPauloToUtc("2026-01-05", 14);
  const c = saoPauloToUtc("2026-01-05", 15);

  it("remove horários que colidem com compromissos", () => {
    const busy = [{ start: saoPauloToUtc("2026-01-05", 14, 30), end: saoPauloToUtc("2026-01-05", 14, 45) }];
    expect(removeBusy([a, b, c], busy)).toEqual([a, c]);
  });

  it("compromisso que termina exatamente no início não bloqueia", () => {
    const busy = [{ start: saoPauloToUtc("2026-01-05", 12), end: saoPauloToUtc("2026-01-05", 13) }];
    expect(removeBusy([a], busy)).toEqual([a]);
  });

  it("compromisso que começa no minuto 50 não bloqueia (sessão de 50 min)", () => {
    const busy = [{ start: saoPauloToUtc("2026-01-05", 13, 50), end: saoPauloToUtc("2026-01-05", 14, 0) }];
    expect(removeBusy([a], busy)).toEqual([a]);
  });
});

describe("preço", () => {
  it("aceita vírgula e ponto", () => {
    expect(parseReais("200")).toBe(20000);
    expect(parseReais("180,50")).toBe(18050);
    expect(parseReais("180.50")).toBe(18050);
  });
  it("rejeita valores inválidos", () => {
    expect(parseReais("")).toBeNull();
    expect(parseReais("abc")).toBeNull();
    expect(parseReais("-10")).toBeNull();
  });
});
