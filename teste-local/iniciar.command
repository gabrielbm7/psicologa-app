#!/bin/zsh
# Teste local do site de agendamento, com simuladores do Google e do Mercado Pago.
# Dê dois cliques neste arquivo. Para parar, feche a janela do Terminal.
set -e
cd "$(dirname "$0")/.."
APP="$PWD"
NODE_DIR="$APP/teste-local/.node"
export PATH="$NODE_DIR/bin:$PATH"

if [ ! -x "$NODE_DIR/bin/node" ]; then
  echo "==> Baixando o Node.js (só na primeira vez)…"
  mkdir -p "$NODE_DIR"
  curl -fsSL https://nodejs.org/dist/v22.24.0/node-v22.24.0-darwin-arm64.tar.gz | tar -xz -C "$NODE_DIR" --strip-components 1
fi

export DATABASE_URL="postgresql://postgres:teste@localhost:5439/psi"
export DIRECT_URL="$DATABASE_URL"
export GOOGLE_CLIENT_ID=cliente-simulado GOOGLE_CLIENT_SECRET=segredo-simulado
export GOOGLE_REDIRECT_URI=http://localhost:3000/api/google/oauth/callback
export GOOGLE_AUTH_URL=http://localhost:4000/auth GOOGLE_OAUTH_BASE=http://localhost:4000/oauth
export GOOGLE_CALENDAR_BASE=http://localhost:4000/cal GOOGLE_USERINFO_URL=http://localhost:4000/userinfo
export GMAIL_BASE=http://localhost:4000/gmail MP_API_BASE=http://localhost:4000/mp
export MP_ACCESS_TOKEN=TEST-simulado MP_WEBHOOK_SECRET=segredo-webhook-simulado
export ADMIN_KEY=teste-psicologa-123 PRECO_ONLINE=200 PRECO_PRESENCIAL=250 APP_URL=http://localhost:3000
export NEXT_PUBLIC_NOME_PROFISSIONAL="Dra. Teste" CONTATO_EMAIL=contato@exemplo.com
export ENDERECO_CONSULTORIO="Rua Exemplo, 100 – São Paulo" NEXT_TELEMETRY_DISABLED=1

if [ ! -d node_modules ] || [ ! -d teste-local/node_modules ]; then
  echo "==> Instalando dependências (só na primeira vez, alguns minutos)…"
  npm install --no-audit --no-fund --loglevel=error
  (cd teste-local && npm install --no-audit --no-fund --loglevel=error)
fi

pids=()
parar() { echo "\n==> Parando…"; kill $pids 2>/dev/null; wait 2>/dev/null; exit 0; }
trap parar INT TERM HUP EXIT

echo "==> Ligando o banco de dados de teste…"
node teste-local/banco.mjs > teste-local/banco.log 2>&1 &
pids+=$!
for i in {1..60}; do grep -q "BANCO PRONTO" teste-local/banco.log 2>/dev/null && break; sleep 1; done
grep -q "BANCO PRONTO" teste-local/banco.log || { echo "O banco não ligou:"; cat teste-local/banco.log; exit 1; }
npx prisma db push --skip-generate --accept-data-loss > /dev/null

if [ ! -f .next/BUILD_ID ]; then
  echo "==> Montando o site (só na primeira vez, 1–2 minutos)…"
  npm run build > teste-local/build.log 2>&1 || { tail -30 teste-local/build.log; exit 1; }
fi

node teste-local/simulador.js > teste-local/simulador.log 2>&1 &
pids+=$!
npx next start -p 3000 > teste-local/site.log 2>&1 &
pids+=$!
sleep 4

cat <<TXT

==============================================================
  Site rodando:        http://localhost:3000
  Painel da psicóloga: http://localhost:3000/admin
                       chave: teste-psicologa-123
  E-mails enviados:    http://localhost:4000/caixa
  Agenda dela:         http://localhost:4000/agenda

  Tudo é simulado: nenhum pagamento, e-mail ou evento é real.
  Para parar, feche esta janela.
==============================================================
TXT
open "http://localhost:3000/admin"
wait
