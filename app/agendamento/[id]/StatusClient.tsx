"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Info = {
  status: "aguardando" | "confirmado" | "expirado" | "cancelado";
  tipo: "ONLINE" | "PRESENCIAL";
  start: string;
};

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
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function describe(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS_LONG[wd]}, ${d} de ${MONTHS[m - 1]}, às ${iso.slice(11, 16)}`;
}

export default function StatusClient({ id }: { id: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let stop = false;
    let tries = 0;
    async function poll() {
      try {
        const res = await fetch(`/api/agendamentos/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.status === 404) return setNotFound(true);
        const data = (await res.json()) as Info;
        if (stop) return;
        setInfo(data);
        // O aviso de pagamento do Mercado Pago pode levar alguns segundos.
        if (data.status === "aguardando" && tries++ < 100)
          setTimeout(poll, 3000);
      } catch {
        if (!stop && tries++ < 100) setTimeout(poll, 5000);
      }
    }
    poll();
    return () => {
      stop = true;
    };
  }, [id]);

  if (notFound) return <Card title="Agendamento não encontrado" />;
  if (!info) return <Card title="Carregando…" />;

  const when = describe(info.start);
  const modo = info.tipo === "ONLINE" ? "online" : "presencial";

  if (info.status === "confirmado") {
    return (
      <Card title="Consulta confirmada" tone="ok">
        <p>
          Sua sessão {modo} está marcada para <strong>{when}</strong> (horário
          de Brasília).
        </p>
        <p className="mt-3">
          Enviamos a confirmação para o seu e-mail
          {info.tipo === "ONLINE" && ", com o link do Google Meet"}. Por lá você
          também pode alterar o horário até as 10h do dia da consulta. Se não
          encontrar, confira a caixa de spam.
        </p>
      </Card>
    );
  }
  if (info.status === "aguardando") {
    return (
      <Card title="Aguardando a confirmação do pagamento">
        <p>
          Seu horário de <strong>{when}</strong> está reservado. Assim que o
          pagamento for aprovado, esta página se atualiza sozinha.
        </p>
        <p className="mt-3 text-[15px] text-ink-2">
          Pix costuma ser aprovado em segundos. Se você fechou o pagamento antes
          de concluir, volte e agende de novo.
        </p>
      </Card>
    );
  }
  return (
    <Card
      title={
        info.status === "expirado"
          ? "A reserva expirou"
          : "Agendamento cancelado"
      }
      tone="warn"
    >
      <p>
        O pagamento não foi concluído a tempo, então o horário de {when} foi
        liberado. Se você pagou e está vendo esta mensagem, não se preocupe:
        entraremos em contato.
      </p>
      <Link href="/" className="btn-primary mt-6">
        Escolher outro horário
      </Link>
    </Card>
  );
}

function Card({
  title,
  tone,
  children,
}: {
  title: string;
  tone?: "ok" | "warn";
  children?: React.ReactNode;
}) {
  const icon = tone === "ok" ? "✓" : tone === "warn" ? "!" : null;
  const iconCls = tone === "ok" ? "selected-fill" : "bg-amber-400 text-white";
  return (
    <div className="glass glass-strong appear rounded-[28px] p-7">
      {icon ? (
        <div
          className={`mb-5 grid size-14 place-items-center rounded-full text-2xl font-bold ${iconCls}`}
        >
          {icon}
        </div>
      ) : (
        <div className="mb-5 size-14 animate-pulse rounded-full bg-black/5" />
      )}
      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">
        {title}
      </h1>
      {children && (
        <div className="mt-3 text-[17px] leading-relaxed text-ink-2 [&_strong]:text-ink">
          {children}
        </div>
      )}
    </div>
  );
}
