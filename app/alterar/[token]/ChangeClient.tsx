"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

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

function dayOf(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return {
    key: iso.slice(0, 10),
    wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay(),
    d,
    m,
  };
}
const label = (iso: string) => {
  const x = dayOf(iso);
  return `${WEEKDAYS_LONG[x.wd]}, ${x.d} de ${MONTHS[x.m - 1]}, às ${iso.slice(11, 16)}`;
};

export default function ChangeClient({
  token,
  current,
}: {
  token: string;
  current: string;
}) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setSlots(null);
    setError(null);
    try {
      const res = await fetch(`/api/alterar/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (!data.canChange)
        throw new Error("O prazo para alterar esta consulta terminou.");
      setSlots(data.slots);
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Erro ao carregar horários.",
      );
      setSlots([]);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const days = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const s of slots ?? [])
      map.set(s.slice(0, 10), [...(map.get(s.slice(0, 10)) ?? []), s]);
    return [...map.entries()].map(([k, list]) => ({
      ...dayOf(k),
      slots: list,
    }));
  }, [slots]);

  useEffect(() => {
    if (days.length && !days.some((d) => d.key === day)) setDay(days[0].key);
  }, [days, day]);

  async function confirm() {
    if (!slot) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/alterar/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start: slot }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível alterar.");
        if (res.status === 409) {
          setSlot(null);
          load();
        }
        return;
      }
      setDone(data.start);
    } catch {
      setError("Sem conexão. Tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <div className="glass glass-strong appear rounded-[28px] p-7">
        <div className="selected-fill mb-5 grid size-14 place-items-center rounded-full text-2xl font-bold">
          ✓
        </div>
        <h2 className="text-[28px] font-bold tracking-tight text-ink">
          Consulta alterada
        </h2>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-2 [&_strong]:text-ink">
          Novo horário: <strong>{label(done)}</strong> (horário de Brasília).
          Você vai receber a confirmação por e-mail.
        </p>
      </div>
    );
  }

  const selected = days.find((d) => d.key === day);

  return (
    <div className="space-y-5">
      <h2 className="px-1 text-[22px] font-bold tracking-tight text-ink">
        Escolha o novo horário
      </h2>
      {slots === null && (
        <p className="px-1 text-ink-2">Carregando horários…</p>
      )}
      {error && (
        <p className="glass rounded-[18px] p-3.5 text-[15px] text-red-700">
          {error}
        </p>
      )}
      {slots && slots.length === 0 && !error && (
        <p className="glass rounded-[22px] p-5 text-ink-2">
          Não há outros horários livres no momento.
        </p>
      )}
      {days.length > 0 && (
        <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 py-2">
          {days.map((d) => (
            <button
              key={d.key}
              type="button"
              aria-pressed={day === d.key}
              onClick={() => {
                setDay(d.key);
                setSlot(null);
              }}
              className={`pressable w-[62px] shrink-0 rounded-[20px] border py-2.5 text-center ${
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
      )}
      {selected && (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {selected.slots
            .filter((s) => s !== current)
            .map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={slot === s}
                onClick={() => setSlot(s)}
                className={`pressable rounded-full border py-3 text-[17px] font-semibold tabular-nums ${
                  slot === s ? "selected-fill" : "glass text-ink"
                }`}
              >
                {s.slice(11, 16)}
              </button>
            ))}
        </div>
      )}
      {slot && (
        <button
          onClick={confirm}
          disabled={saving}
          className="btn-primary appear"
        >
          {saving ? "Alterando…" : `Mudar para ${label(slot)}`}
        </button>
      )}
    </div>
  );
}
