"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Tipo = "ONLINE" | "PRESENCIAL";

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const WEEKDAYS_LONG = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];
const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

// Os horários chegam como "YYYY-MM-DDTHH:mm:00-03:00" (horário de Brasília).
function dayOf(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { key: iso.slice(0, 10), wd, d, m };
}
const timeOf = (iso: string) => iso.slice(11, 16);

function formatPhone(v: string) {
  const n = v.replace(/\D/g, "").slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 7) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, n.length - 4)}-${n.slice(-4)}`;
}

export default function BookingClient({
  prices,
}: {
  prices: Record<Tipo, string | null>;
}) {
  const [tipo, setTipo] = useState<Tipo>("ONLINE");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (t: Tipo) => {
    setSlots(null);
    setLoadError(null);
    try {
      const res = await fetch(`/api/slots?tipo=${t}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao carregar horários.");
      setSlots(data.slots as string[]);
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Erro ao carregar horários.",
      );
      setSlots([]);
    }
  }, []);

  useEffect(() => {
    setSlot(null);
    load(tipo);
  }, [tipo, load]);

  const days = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const s of slots ?? []) {
      const k = s.slice(0, 10);
      map.set(k, [...(map.get(k) ?? []), s]);
    }
    return [...map.entries()].map(([key, list]) => ({
      ...dayOf(key),
      slots: list,
    }));
  }, [slots]);

  useEffect(() => {
    if (days.length && !days.some((d) => d.key === day)) setDay(days[0].key);
  }, [days, day]);

  const selectedDay = days.find((d) => d.key === day);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) return;
    setFormError(null);
    setSending(true);
    try {
      const res = await fetch("/api/agendamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo,
          start: slot,
          nome,
          email,
          telefone,
          consentimento,
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Não foi possível agendar.");
        if (res.status === 409) {
          setSlot(null);
          load(tipo);
        }
        setSending(false);
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch {
      setFormError("Sem conexão. Verifique sua internet e tente de novo.");
      setSending(false);
    }
  }

  const tipos = ["ONLINE", "PRESENCIAL"] as const;

  return (
    <div className="space-y-9">
      {/* 1. Modalidade: controle segmentado */}
      <section className="appear">
        <StepTitle>Modalidade</StepTitle>
        <div
          className="glass relative grid grid-cols-2 rounded-[22px] p-1"
          role="radiogroup"
        >
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-[18px] bg-white shadow-[0_3px_10px_rgb(0_0_0/0.08),0_1px_1px_rgb(0_0_0/0.04)] transition-transform duration-500 ease-[cubic-bezier(0.3,1.3,0.5,1)]"
            style={{
              transform: tipo === "PRESENCIAL" ? "translateX(100%)" : "none",
            }}
          />
          {tipos.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              onClick={() => setTipo(t)}
              className="relative z-10 rounded-[18px] px-4 py-3 text-left"
            >
              <span
                className={`block text-[17px] font-semibold transition-colors ${tipo === t ? "text-ink" : "text-ink-2"}`}
              >
                {t === "ONLINE" ? "Online" : "Presencial"}
              </span>
              <span className="block text-[13px] text-ink-2">
                {t === "ONLINE" ? "Google Meet" : "No consultório"}
                {prices[t] && ` · ${prices[t]}`}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 2. Dia e horário */}
      <section className="appear" style={{ animationDelay: "80ms" }}>
        <StepTitle>Dia e horário</StepTitle>
        {slots === null && <SkeletonDays />}
        {loadError && (
          <div className="glass rounded-[22px] p-4 text-[15px] text-red-700">
            {loadError}{" "}
            <button
              className="font-semibold underline"
              onClick={() => load(tipo)}
            >
              Tentar de novo
            </button>
          </div>
        )}
        {slots && !loadError && days.length === 0 && (
          <p className="glass rounded-[22px] p-5 text-[15px] text-ink-2">
            Não há horários livres nas próximas 3 semanas. Tente a outra
            modalidade ou volte em alguns dias.
          </p>
        )}
        {days.length > 0 && (
          <>
            <div className="no-scrollbar -mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 py-2">
              {days.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    setDay(d.key);
                    setSlot(null);
                  }}
                  aria-pressed={day === d.key}
                  className={`pressable w-[62px] shrink-0 snap-start rounded-[20px] border py-2.5 text-center ${
                    day === d.key ? "selected-fill" : "glass text-ink"
                  }`}
                >
                  <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-70">
                    {WEEKDAYS[d.wd]}
                  </span>
                  <span className="block text-[22px] font-semibold leading-tight tabular-nums">
                    {d.d}
                  </span>
                  <span className="block text-[11px] opacity-70">
                    {MONTHS[d.m - 1]}
                  </span>
                </button>
              ))}
            </div>
            {selectedDay && (
              <div key={selectedDay.key} className="appear mt-3">
                <p className="mb-2.5 px-1 text-[13px] text-ink-2">
                  {WEEKDAYS_LONG[selectedDay.wd]}, {selectedDay.d} de{" "}
                  {MONTHS[selectedDay.m - 1]} · horário de Brasília
                </p>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {selectedDay.slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSlot(s)}
                      aria-pressed={slot === s}
                      className={`pressable rounded-full border py-3 text-[17px] font-semibold tabular-nums ${
                        slot === s ? "selected-fill" : "glass text-ink"
                      }`}
                    >
                      {timeOf(s)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* 3. Dados */}
      {slot && (
        <section className="appear">
          <StepTitle>Seus dados</StepTitle>
          <form onSubmit={submit} className="space-y-4">
            <input
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="absolute -left-[9999px] h-0 w-0 opacity-0"
            />
            <div className="glass glass-strong overflow-hidden rounded-[22px]">
              <Field label="Nome completo">
                <input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  minLength={3}
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Como você se chama"
                  className="field"
                />
              </Field>
              <Field label="E-mail">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  inputMode="email"
                  placeholder="voce@email.com"
                  className="field"
                />
              </Field>
              <Field label="WhatsApp com DDD">
                <input
                  type="tel"
                  value={telefone}
                  onChange={(e) => setTelefone(formatPhone(e.target.value))}
                  required
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="(11) 91234-5678"
                  className="field"
                />
              </Field>
            </div>
            <p className="-mt-2 px-4 text-[13px] text-ink-2">
              A confirmação e o link para alterar chegam no seu e-mail.
            </p>

            <label className="glass flex items-center gap-4 rounded-[22px] px-4 py-3.5 text-[15px] leading-snug">
              <span className="flex-1">
                Concordo com o uso destes dados para agendar e realizar a
                consulta, conforme a{" "}
                <a
                  href="/privacidade"
                  target="_blank"
                  className="font-medium text-accent"
                >
                  política de privacidade
                </a>
                .
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={consentimento}
                onChange={(e) => setConsentimento(e.target.checked)}
                required
              />
            </label>

            <div className="glass rounded-[22px] p-4">
              <p className="text-[13px] font-medium uppercase tracking-wide text-ink-2">
                Resumo
              </p>
              <p className="mt-1 text-[17px] font-semibold">
                {selectedDay &&
                  `${WEEKDAYS_LONG[selectedDay.wd]}, ${selectedDay.d} de ${MONTHS[selectedDay.m - 1]}`}{" "}
                às {timeOf(slot)}
              </p>
              <p className="text-[15px] text-ink-2">
                {tipo === "ONLINE" ? "Online" : "Presencial"} · 50 minutos
                {prices[tipo] && <> · {prices[tipo]}</>}
              </p>
            </div>

            {formError && (
              <p className="glass rounded-[18px] p-3.5 text-[15px] text-red-700">
                {formError}
              </p>
            )}

            <button disabled={sending} className="btn-primary">
              {sending ? "Reservando horário…" : "Ir para o pagamento"}
            </button>
            <p className="text-center text-[13px] text-ink-2">
              Pix ou cartão pelo Mercado Pago. O horário fica reservado por 15
              minutos.
            </p>
          </form>
        </section>
      )}
    </div>
  );
}

function StepTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 px-1 text-[22px] font-bold tracking-tight text-ink">
      {children}
    </h2>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="row block px-4 py-2.5">
      <span className="block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
    </label>
  );
}

function SkeletonDays() {
  return (
    <div className="flex gap-2.5 py-2" aria-label="Carregando horários">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="glass h-[78px] w-[62px] shrink-0 animate-pulse rounded-[20px]"
        />
      ))}
    </div>
  );
}
