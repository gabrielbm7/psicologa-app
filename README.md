# Agendamento de consultas

Site em que o paciente escolhe o horário, **paga antes** (Pix ou cartão, pelo Mercado Pago) e a consulta entra
automaticamente no **Google Agenda** da psicóloga. O paciente recebe um e-mail de confirmação (enviado pelo Gmail
dela) com um link para **alterar a consulta até as 10h do dia**, conforme a disponibilidade.

## Regras

- Sessões de 50 minutos, de segunda a sexta. Presencial: 13h às 17h. Online: 13h às 17h e 19h.
- Um dia pode ser marcado (e alterado) até as **10h da manhã desse mesmo dia** (horário de Brasília).
- Ao clicar em "Ir para o pagamento", o horário fica reservado por 15 minutos. Se o pagamento não for aprovado
  nesse prazo, o horário volta a ficar livre.
- Qualquer compromisso **ocupado** no Google Agenda dela bloqueia o horário no site. Feriados e férias: crie um
  evento de dia inteiro e marque-o como **"Ocupado"** (eventos de dia inteiro vêm como "Disponível" por padrão).

## Configuração (uma vez só)

### 1. Google (Agenda e Gmail)

1. Em <https://console.cloud.google.com>, crie um projeto.
2. **APIs e serviços → Biblioteca**: ative a **Google Calendar API** e a **Gmail API**.
3. **Tela de consentimento OAuth**: tipo "Externo", preencha nome e e-mail e adicione o e-mail dela como usuária
   de teste. Depois clique em **"Publicar app"** (modo *Em produção*). Em modo "Teste" a conexão expira a cada 7
   dias. O Google vai mostrar um aviso de "app não verificado" na hora de conectar; como é só ela quem conecta,
   basta clicar em "Avançado → continuar".
4. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**. Em "URIs de redirecionamento
   autorizados", coloque `https://SEU-DOMINIO/api/google/oauth/callback`.
5. Copie o **ID do cliente** e a **chave secreta**.

### 2. Mercado Pago

1. Em <https://www.mercadopago.com.br/developers/panel/app>, crie uma aplicação (Checkout Pro).
2. Copie o **Access Token de produção** (`APP_USR-...`). Para testar sem cobrar, use o de teste e
   `MP_SANDBOX=1`.
3. Em **Webhooks**, cadastre `https://SEU-DOMINIO/api/webhooks/mercadopago`, marque o evento **Pagamentos** e copie
   a **assinatura secreta**.

### 3. Vercel → Settings → Environment Variables

| Variável | O que é |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | Banco Postgres (já existiam) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Do passo 1 |
| `GOOGLE_REDIRECT_URI` | `https://SEU-DOMINIO/api/google/oauth/callback` |
| `MP_ACCESS_TOKEN` | Do passo 2 |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do webhook |
| `ADMIN_KEY` | Senha do painel `/admin` (mínimo 12 caracteres, invente uma longa) |
| `PRECO_ONLINE`, `PRECO_PRESENCIAL` | Valor em reais, ex.: `200` ou `180,00` (ou `PRECO_SESSAO` para os dois) |
| `APP_URL` | `https://SEU-DOMINIO` |
| `NEXT_PUBLIC_NOME_PROFISSIONAL` | Ex.: `Dra. Ana Souza` |
| `CONTATO_EMAIL` | E-mail mostrado na política de privacidade |
| `ENDERECO_CONSULTORIO` | Endereço para as consultas presenciais |
| `MP_SANDBOX` | Opcional: `1` para usar o checkout de teste |

### 4. Banco de dados

Com o `DATABASE_URL` de produção: `npm run db:push`. Só adiciona colunas novas; não apaga dados.

### 5. Conectar a agenda

Abra `https://SEU-DOMINIO/admin`, entre com a `ADMIN_KEY` e clique em **Conectar Google Agenda**, usando a conta
Google dela. Pronto: os horários aparecem no site.

## Painel `/admin`

Mostra as consultas, o status da conexão com o Google e avisos. Se aparecer **REEMBOLSAR**, o pagamento chegou
depois de o horário ter sido ocupado: devolva pelo Mercado Pago e combine outro horário com o paciente. Se o
evento ou o e-mail falharem, o botão **Sincronizar** tenta de novo.

## Desenvolvimento

```bash
npm install
npm test        # testes automáticos
npm run build
```
