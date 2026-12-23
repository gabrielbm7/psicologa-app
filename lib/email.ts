// Texto dos e-mails enviados ao paciente.
import { ENDERECO_CONSULTORIO, NOME_PROFISSIONAL, TIPO_LABEL, type Tipo } from "./config";
import { formatDateTime, formatDay } from "./format";
import type { Email } from "./google";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type ConfirmationInput = {
  to: string;
  nome: string;
  tipo: Tipo;
  start: Date;
  meetLink: string | null;
  manageUrl: string;
  alterada: boolean;
};

export function confirmationEmail(i: ConfirmationInput): Email {
  const primeiroNome = i.nome.split(" ")[0];
  const quando = formatDateTime(i.start);
  const prazo = `até as 10h de ${formatDay(i.start)}`;
  const onde =
    i.tipo === "ONLINE"
      ? i.meetLink
        ? `Online, pelo Google Meet: ${i.meetLink}`
        : "Online, pelo Google Meet (o link está no convite do Google Agenda)."
      : ENDERECO_CONSULTORIO
        ? `Presencial: ${ENDERECO_CONSULTORIO}`
        : "Presencial, no consultório.";
  const assinatura = NOME_PROFISSIONAL || "";
  const titulo = i.alterada ? "Consulta alterada" : "Consulta confirmada";

  const text = [
    `Olá, ${primeiroNome}!`,
    "",
    i.alterada ? "Sua consulta foi alterada. O novo horário é:" : "Sua consulta está confirmada:",
    "",
    `${quando} (horário de Brasília) · 50 minutos`,
    onde,
    "",
    `Precisa mudar? Você pode alterar a sua consulta ${prazo}, conforme a disponibilidade da agenda:`,
    i.manageUrl,
    "",
    "Até breve,",
    assinatura,
  ].join("\n");

  const onlineHtml =
    i.tipo === "ONLINE" && i.meetLink
      ? `Online, pelo Google Meet<br><a href="${esc(i.meetLink)}" style="color:#0e7c74;text-decoration:none;font-weight:600">${esc(i.meetLink)}</a>`
      : esc(onde);

  const font = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',Helvetica,Arial,sans-serif";
  const html = `<!doctype html><html lang="pt-BR"><head><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#eef1f4;background-image:linear-gradient(160deg,#dff2ef 0%,#eef1f4 45%,#f6ece6 100%);font-family:${font};color:#1d1d1f;-webkit-font-smoothing:antialiased">
<div style="max-width:520px;margin:0 auto;padding:40px 16px">
  <div style="background:#ffffff;border-radius:28px;padding:36px 28px;box-shadow:0 12px 40px rgba(16,24,40,0.10);border:1px solid rgba(255,255,255,0.9)">
    <div style="width:56px;height:56px;border-radius:28px;background:#0e7c74;background-image:linear-gradient(180deg,#14968c,#0a5f59);color:#ffffff;font-size:28px;line-height:56px;text-align:center;font-weight:700">${i.alterada ? "↻" : "✓"}</div>
    <h1 style="margin:22px 0 8px;font-size:28px;line-height:1.15;font-weight:700;letter-spacing:-0.02em">${titulo}</h1>
    <p style="margin:0 0 26px;font-size:17px;line-height:1.5;color:#6e6e73">Olá, ${esc(primeiroNome)}! ${
      i.alterada ? "O novo horário da sua consulta é:" : "Sua consulta está confirmada."
    }</p>
    <div style="background:#f5f5f7;border-radius:20px;padding:18px 20px">
      <p style="margin:0;font-size:13px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#6e6e73">Quando</p>
      <p style="margin:4px 0 0;font-size:19px;font-weight:600;line-height:1.35">${esc(quando)}</p>
      <p style="margin:2px 0 0;font-size:15px;color:#6e6e73">Horário de Brasília · 50 minutos · ${TIPO_LABEL[i.tipo]}</p>
      <div style="height:1px;background:#e3e3e8;margin:16px 0"></div>
      <p style="margin:0;font-size:13px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#6e6e73">Onde</p>
      <p style="margin:4px 0 0;font-size:16px;line-height:1.45">${onlineHtml}</p>
    </div>
    <p style="margin:28px 0 16px;font-size:16px;line-height:1.5;color:#1d1d1f">Precisa mudar? Você pode alterar a sua consulta <strong>${esc(prazo)}</strong>, conforme a disponibilidade da agenda.</p>
    <a href="${esc(i.manageUrl)}" style="display:block;background:#0e7c74;background-image:linear-gradient(180deg,#14968c,#0a5f59);color:#ffffff;text-decoration:none;text-align:center;padding:16px 20px;border-radius:999px;font-size:17px;font-weight:600">Alterar minha consulta</a>
    <p style="margin:30px 0 0;font-size:16px;line-height:1.5;color:#6e6e73">Até breve,<br><span style="color:#1d1d1f;font-weight:600">${esc(assinatura)}</span></p>
  </div>
</div></body></html>`;

  return { to: i.to, subject: `${titulo}: ${quando}`, text, html };
}
