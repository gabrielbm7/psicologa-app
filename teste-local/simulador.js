// Simulador do Google (login, Agenda, Gmail) e do Mercado Pago, só para testar no computador.
// Nada aqui fala com o Google ou com o Mercado Pago de verdade.
const http = require("http");
const crypto = require("crypto");

const APP = "http://localhost:3000";
const SECRET = process.env.MP_WEBHOOK_SECRET;
const s = { busy: [], events: {}, prefs: {}, payments: {}, emails: [] };
let payN = 1000;

const page = (title, body) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;background:#f2f2f7;margin:0;padding:24px;color:#1d1d1f}
.c{max-width:480px;margin:0 auto;background:#fff;border-radius:20px;padding:24px;box-shadow:0 8px 30px rgba(0,0,0,.08)}
.tag{display:inline-block;background:#fff3cd;color:#7a5b00;border-radius:8px;padding:4px 10px;font-size:13px;margin-bottom:12px}
button,.b{display:block;width:100%;border:0;border-radius:999px;padding:14px;font-size:17px;font-weight:600;margin-top:10px;cursor:pointer;text-align:center;text-decoration:none}
.p{background:#009ee3;color:#fff}.g{background:#1a73e8;color:#fff}.n{background:#e5e5ea;color:#1d1d1f}
a{color:#0e7c74}li{margin:10px 0}</style></head><body><div class="c">${body}</div></body></html>`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const json = (res, code, obj) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
};
const html = (res, body, code = 200) => {
  res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" });
  res.end(body);
};

async function sendWebhook(paymentId) {
  const ts = String(Math.floor(Date.now() / 1000));
  const reqId = crypto.randomUUID();
  const v1 = crypto.createHmac("sha256", SECRET).update(`id:${paymentId};request-id:${reqId};ts:${ts};`).digest("hex");
  const r = await fetch(`${APP}/api/webhooks/mercadopago?data.id=${paymentId}&type=payment`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": reqId },
    body: JSON.stringify({ type: "payment", data: { id: paymentId } }),
  });
  console.log("webhook enviado:", r.status, await r.text());
}

function decodeEmail(raw) {
  const parts = raw.split(/--b[0-9a-f]+/);
  const dec = (p) => Buffer.from(p.split("\r\n\r\n")[1].replace(/\s/g, ""), "base64").toString("utf8");
  const subj = (raw.match(/^Subject: (.*)$/m) || [])[1] || "";
  const m = subj.match(/=\?UTF-8\?B\?(.*?)\?=/);
  return { to: (raw.match(/^To: (.*)$/m) || [])[1], subject: m ? Buffer.from(m[1], "base64").toString("utf8") : subj, html: dec(parts[2]) };
}

http
  .createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const url = new URL(req.url, "http://x");
      const p = url.pathname;
      const data = () => (body ? JSON.parse(body) : {});
      const form = () => Object.fromEntries(new URLSearchParams(body));
      try {
        // ---------- Google: tela de login/permissão ----------
        if (p === "/auth") {
          const back = `${url.searchParams.get("redirect_uri")}?code=codigo-simulado&state=${encodeURIComponent(url.searchParams.get("state"))}`;
          return html(res, page("Google", `<span class="tag">SIMULAÇÃO</span><h2>Fazer login com o Google</h2>
<p>O site de agendamento quer acessar a <b>Agenda</b> e <b>enviar e-mails</b> em nome de <b>dra.teste@gmail.com</b>.</p>
<a class="b g" href="${esc(back)}">Permitir</a><a class="b n" href="${esc(back.replace("code=codigo-simulado", "error=access_denied"))}">Cancelar</a>`));
        }
        if (p === "/oauth/token") return json(res, 200, { access_token: "at-" + Date.now(), refresh_token: "rt-simulado", expires_in: 3600, token_type: "Bearer" });
        if (p === "/userinfo") return json(res, 200, { email: "dra.teste@gmail.com", name: "Dra. Teste" });

        // ---------- Google Agenda ----------
        if (p === "/cal/freeBusy") return json(res, 200, { calendars: { primary: { busy: s.busy } } });
        if (p === "/cal/calendars/primary/events" && req.method === "POST") {
          const ev = data();
          if (s.events[ev.id]) return json(res, 409, {});
          s.events[ev.id] = ev;
          ev.hangoutLink = ev.conferenceData ? "https://meet.google.com/abc-defg-hij" : undefined;
          return json(res, 200, { id: ev.id, hangoutLink: ev.hangoutLink });
        }
        if (p.startsWith("/cal/calendars/primary/events/")) {
          const ev = s.events[decodeURIComponent(p.split("/").pop())];
          if (!ev) return json(res, 404, {});
          if (req.method === "PATCH") Object.assign(ev, data());
          return json(res, 200, { id: ev.id, hangoutLink: ev.hangoutLink });
        }

        // ---------- Gmail ----------
        if (p === "/gmail/users/me/messages/send") {
          s.emails.unshift(decodeEmail(Buffer.from(data().raw, "base64url").toString("utf8")));
          return json(res, 200, { id: "m" + s.emails.length });
        }

        // ---------- Mercado Pago ----------
        if (p === "/mp/checkout/preferences") {
          const pref = data();
          const id = "pref-" + crypto.randomBytes(4).toString("hex");
          s.prefs[id] = pref;
          return json(res, 201, { id, init_point: `http://localhost:4000/checkout?pref=${id}` });
        }
        if (p.startsWith("/mp/v1/payments/")) {
          const pay = s.payments[p.split("/").pop()];
          return pay ? json(res, 200, pay) : json(res, 404, {});
        }
        if (p === "/checkout" && req.method === "GET") {
          const id = url.searchParams.get("pref");
          const pref = s.prefs[id];
          if (!pref) return html(res, page("Mercado Pago", "Link de pagamento inválido."), 404);
          const it = pref.items[0];
          return html(res, page("Mercado Pago", `<span class="tag">SIMULAÇÃO – nenhum dinheiro é cobrado</span>
<h2>Mercado Pago</h2><p>${esc(it.title)}</p><p style="font-size:32px;font-weight:700;margin:8px 0 20px">R$ ${it.unit_price.toFixed(2).replace(".", ",")}</p>
<form method="post" action="/checkout/pagar"><input type="hidden" name="pref" value="${id}">
<button class="p" name="como" value="pix">Pagar com Pix</button><button class="p" name="como" value="cartao">Pagar com cartão</button></form>
<a class="b n" href="${esc(pref.back_urls.failure)}">Desistir</a>`));
        }
        if (p === "/checkout/pagar" && req.method === "POST") {
          const f = form();
          const pref = s.prefs[f.pref];
          const id = String(++payN);
          s.payments[id] = {
            id: Number(id),
            status: "approved",
            external_reference: pref.external_reference,
            transaction_amount: pref.items[0].unit_price,
            currency_id: "BRL",
            payment_method_id: f.como,
          };
          setTimeout(() => sendWebhook(id).catch((e) => console.error(e)), 1500); // como o real, chega uns segundos depois
          res.writeHead(303, { Location: pref.back_urls.success });
          return res.end();
        }

        // ---------- Páginas para você acompanhar o teste ----------
        if (p === "/caixa") {
          const list = s.emails.map((e, i) => `<li><a href="/caixa/${i}">${esc(e.subject)}</a><br><small>para ${esc(e.to)}</small></li>`).join("");
          return html(res, page("Caixa de entrada", `<span class="tag">SIMULAÇÃO</span><h2>E-mails enviados aos pacientes</h2>
${list ? `<ul>${list}</ul>` : "<p>Nenhum e-mail ainda. Faça um agendamento e pague.</p>"}<p><a href="/caixa">Atualizar</a> · <a href="/agenda">Agenda da psicóloga</a></p>`));
        }
        if (p.startsWith("/caixa/")) {
          const e = s.emails[Number(p.split("/")[2])];
          return e ? html(res, e.html) : html(res, "não encontrado", 404);
        }
        if (p === "/agenda") {
          const fmt = (d) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" });
          const list = Object.values(s.events)
            .sort((a, b) => a.start.dateTime.localeCompare(b.start.dateTime))
            .map((e) => `<li><b>${esc(fmt(e.start.dateTime))}</b><br>${esc(e.summary)}${e.hangoutLink ? "<br><small>Meet: " + e.hangoutLink + "</small>" : ""}</li>`)
            .join("");
          return html(res, page("Agenda", `<span class="tag">SIMULAÇÃO</span><h2>Google Agenda da psicóloga</h2>
${list ? `<ul>${list}</ul>` : "<p>Nenhuma consulta na agenda ainda.</p>"}<p><a href="/agenda">Atualizar</a> · <a href="/caixa">E-mails</a></p>`));
        }
        json(res, 404, { error: "rota simulada inexistente: " + p });
      } catch (e) {
        console.error(e);
        json(res, 500, { error: String(e) });
      }
    });
  })
  .listen(4000, () => console.log("Simulador em http://localhost:4000"));
