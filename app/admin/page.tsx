import type { Metadata } from "next";
import { isAdmin } from "@/lib/admin";
import { formatBRL, TIPO_LABEL } from "@/lib/config";
import { formatDateTime } from "@/lib/format";
import { getProvider } from "@/lib/google";
import { prisma } from "@/lib/prisma";
import { login, logout, sync } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Painel", robots: { index: false } };

const GOOGLE_MSG: Record<string, string> = {
  ok: "Google Agenda conectada.",
  cancelado: "Conexão cancelada.",
  invalido: "A conexão expirou. Tente de novo.",
  erro: "Não foi possível conectar. Veja os logs da Vercel.",
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; google?: string }>;
}) {
  const sp = await searchParams;

  if (!process.env.ADMIN_KEY) {
    return (
      <Shell>
        <p className="text-ink-2">
          Defina a variável{" "}
          <code className="rounded bg-stone-100 px-1">ADMIN_KEY</code> na Vercel
          para usar o painel.
        </p>
      </Shell>
    );
  }

  if (!(await isAdmin())) {
    return (
      <Shell>
        <form action={login} className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-ink-2">
              Chave de acesso
            </span>
            <input
              name="key"
              type="password"
              required
              autoComplete="current-password"
              className="mt-1 glass w-full rounded-[14px] px-4 py-3 text-base outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            />
          </label>
          {sp.erro && <p className="text-sm text-red-700">Chave incorreta.</p>}
          <button className="btn-primary">
            Entrar
          </button>
        </form>
      </Shell>
    );
  }

  const provider = await getProvider();
  const google = provider
    ? await prisma.googleAuth.findUnique({ where: { providerId: provider.id } })
    : null;
  const now = new Date();
  const appts = provider
    ? await prisma.appointment.findMany({
        where: {
          providerId: provider.id,
          OR: [
            {
              status: "CONFIRMADO",
              endUtc: { gt: new Date(now.getTime() - 7 * 864e5) },
            },
            { status: "HOLD", holdExpiresAt: { gt: now } },
            {
              note: { not: null },
              createdAt: { gt: new Date(now.getTime() - 30 * 864e5) },
            },
          ],
        },
        orderBy: { startUtc: "asc" },
        take: 200,
      })
    : [];

  return (
    <Shell>
      <section className="glass rounded-[22px] p-5">
        <h2 className="font-semibold text-ink">Google Agenda</h2>
        {sp.google && (
          <p className="mt-1 text-sm text-accent">
            {GOOGLE_MSG[sp.google] ?? ""}
          </p>
        )}
        <p className="mt-2 text-sm text-ink-2">
          {google
            ? `Conectada${provider ? ` (${provider.email})` : ""}. As consultas pagas entram automaticamente.`
            : "Ainda não conectada. Sem isso, o site não mostra horários."}
        </p>
        <a
          href="/api/google/oauth/start"
          className="mt-4 inline-block rounded-xl selected-fill px-4 py-2.5 text-sm font-medium text-white "
        >
          {google ? "Reconectar" : "Conectar Google Agenda"}
        </a>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 font-semibold text-ink">Consultas</h2>
        {appts.length === 0 && (
          <p className="text-sm text-ink-2">Nenhuma consulta por enquanto.</p>
        )}
        <ul className="space-y-3">
          {appts.map((a) => (
            <li
              key={a.id}
              className="glass rounded-[22px] p-4 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {formatDateTime(a.startUtc)}
                </span>
                <StatusBadge status={a.status} />
              </div>
              <p className="mt-1 text-ink-2">
                {a.userName} · {TIPO_LABEL[a.tipo]}
                {a.priceCents != null && ` · ${formatBRL(a.priceCents)}`}
              </p>
              <p className="text-ink-2">
                {a.userEmail}
                {a.userPhone && ` · ${a.userPhone}`}
              </p>
              {a.rescheduledAt && (
                <p className="mt-1 text-xs text-ink-2">
                  Alterada pelo paciente.
                </p>
              )}
              {a.note && (
                <p className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-900">
                  {a.note}
                </p>
              )}
              {a.status === "CONFIRMADO" &&
                (!a.googleEventId || !a.emailSentAt) && (
                  <form action={sync} className="mt-2">
                    <input type="hidden" name="id" value={a.id} />
                    <button className="glass pressable rounded-full px-4 py-1.5 font-medium text-accent">
                      Sincronizar (agenda e e-mail)
                    </button>
                  </form>
                )}
            </li>
          ))}
        </ul>
      </section>

      <form action={logout} className="mt-8">
        <button className="text-sm text-ink-2 underline">Sair</button>
      </form>
    </Shell>
  );
}

function StatusBadge({
  status,
}: {
  status: "HOLD" | "CONFIRMADO" | "CANCELADO";
}) {
  const map = {
    HOLD: ["Aguardando pagamento", "bg-amber-100 text-amber-900"],
    CONFIRMADO: ["Confirmada", "bg-teal-100 text-teal-900"],
    CANCELADO: ["Cancelada", "bg-stone-200 text-ink-2"],
  } as const;
  const [label, cls] = map[status];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <h1 className="mb-6 text-2xl font-semibold text-ink">Painel da agenda</h1>
      {children}
    </main>
  );
}
