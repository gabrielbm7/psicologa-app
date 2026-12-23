import type { Metadata } from "next";
import Link from "next/link";
import { CONTATO_EMAIL, NOME_PROFISSIONAL } from "@/lib/config";

export const metadata: Metadata = { title: "Política de privacidade" };

// Texto-base. A profissional deve revisar e ajustar à sua realidade.
export default function Privacidade() {
  const quem = NOME_PROFISSIONAL || "a psicóloga responsável por este site";
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <div className="glass glass-strong appear rounded-[28px] p-7 text-[17px] leading-relaxed text-ink-2">
        <h1 className="text-[28px] font-bold tracking-tight text-ink">
          Como seus dados são usados
        </h1>
        <div className="mt-6 space-y-4">
          <p>
            Os dados informados no agendamento (nome, e-mail e WhatsApp) são
            tratados por {quem}, conforme a Lei Geral de Proteção de Dados (Lei
            13.709/2018), apenas para agendar, confirmar e realizar a sua
            consulta, e para contato sobre ela.
          </p>
          <p>
            Para isso, eles são compartilhados somente com: o{" "}
            <strong>Mercado Pago</strong>, que processa o pagamento; e o{" "}
            <strong>Google</strong>, onde a consulta é registrada na agenda da
            profissional e de onde sai o convite e o link da sessão online. Não
            vendemos nem usamos seus dados para publicidade.
          </p>
          <p>
            Este site não pede nem guarda informações sobre a sua saúde ou o
            motivo da consulta. Os dados de agendamento são mantidos pelo tempo
            necessário às obrigações profissionais e legais.
          </p>
          <p>
            Você pode pedir acesso, correção ou exclusão dos seus dados a
            qualquer momento
            {CONTATO_EMAIL ? (
              <>
                {" "}
                pelo e-mail{" "}
                <a className="underline" href={`mailto:${CONTATO_EMAIL}`}>
                  {CONTATO_EMAIL}
                </a>
              </>
            ) : (
              " pelos canais de contato da profissional"
            )}
            .
          </p>
        </div>
        <Link href="/" className="mt-8 inline-block font-medium text-accent">
          Voltar ao agendamento
        </Link>
      </div>
    </main>
  );
}
