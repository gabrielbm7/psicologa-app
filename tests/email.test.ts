import { describe, expect, it } from "vitest";
import { confirmationEmail } from "@/lib/email";
import { saoPauloToUtc } from "@/lib/slots";

const base = {
  to: "paciente@example.com",
  nome: "Maria <script>alert(1)</script> Silva",
  tipo: "ONLINE" as const,
  start: saoPauloToUtc("2026-01-07", 15),
  meetLink: "https://meet.google.com/abc-defg-hij",
  manageUrl: "https://exemplo.com/alterar/tok123",
  alterada: false,
};

describe("e-mail de confirmação", () => {
  it("traz data, link do Meet e o link de alteração com o prazo das 10h", () => {
    const e = confirmationEmail(base);
    expect(e.subject).toContain("Consulta confirmada");
    expect(e.text).toContain("quarta-feira, 7 de janeiro, às 15:00");
    expect(e.text).toContain("até as 10h de quarta-feira, 7 de janeiro");
    expect(e.text).toContain(base.manageUrl);
    expect(e.html).toContain(`href="${base.manageUrl}"`);
    expect(e.html).toContain(base.meetLink);
  });

  it("escapa HTML no nome do paciente", () => {
    const e = confirmationEmail(base);
    expect(e.html).not.toContain("<script>");
  });

  it("muda o título quando a consulta foi alterada", () => {
    expect(confirmationEmail({ ...base, alterada: true }).subject).toContain("Consulta alterada");
  });
});
