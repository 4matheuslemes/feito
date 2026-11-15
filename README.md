# Checklist

App pessoal de checklist. Você descreve em linguagem natural o que precisa fazer, a IA (Gemini) interpreta o texto e o código gera os itens datados. O uso diário é abrir o app, ver os itens de hoje e marcar.

Stack: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (autenticação e banco) e Gemini via API REST.

## Pré-requisitos

- Projeto no Supabase com a tabela `public.tarefas` já criada (colunas `id`, `user_id`, `titulo`, `data`, `feito`, `grupo`, `serie_id`, `criado_em`) e RLS ativo. Este projeto não cria nem altera o schema.
- Login por e-mail ativado no Supabase (Authentication → Providers → Email).
- Chave gratuita do Gemini em https://aistudio.google.com/apikey.

## Configurar o `.env.local`

1. Copie o arquivo de exemplo:

   ```bash
   cp .env.local.example .env.local
   ```

   No Windows (PowerShell): `Copy-Item .env.local.example .env.local`

2. Preencha os valores:

   | Variável | Onde encontrar |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → chave `anon` (public) |
   | `GEMINI_API_KEY` | Google AI Studio → Get API key |
   | `GEMINI_MODEL` | Nome do modelo com faixa gratuita. Padrão do exemplo: `gemini-3.8-flash` |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Chave pública VAPID (base64url) para Web Push |
   | `VAPID_PRIVATE_KEY` | Chave privada VAPID (apenas no servidor, sem `NEXT_PUBLIC_`) |
   | `VAPID_SUBJECT` | Identificador VAPID (`mailto:...` ou URL HTTPS do app) |
   | `CRON_SECRET` | Segredo para proteger a rota de envio automático (servidor) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → chave `service_role` (apenas servidor) |

   `GEMINI_API_KEY`, `GEMINI_MODEL`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` e `SUPABASE_SERVICE_ROLE_KEY` são lidas somente no servidor. Nunca use o prefixo `NEXT_PUBLIC_` nelas.

3. No Supabase, em Authentication → URL Configuration, adicione `http://localhost:3000/auth/callback` em **Redirect URLs** (e `http://localhost:3000` como Site URL durante o desenvolvimento).

## Rodar

```bash
npm install
npm run dev
```

Abra http://localhost:3000, informe seu e-mail em `/login` e use o link recebido.

Outros comandos: `npm run lint` e `npm run build`.

## Publicar na Vercel

1. Envie o projeto para um repositório Git e importe-o na Vercel.
2. Em Settings → Environment Variables, cadastre as quatro variáveis: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY` e `GEMINI_MODEL`.
3. Faça o deploy e copie a URL de produção (ex.: `https://seu-app.vercel.app`).
4. No Supabase, em Authentication → URL Configuration:
   - **Site URL**: `https://seu-app.vercel.app`
   - **Redirect URLs**: adicione `https://seu-app.vercel.app/auth/callback`

## Ativar notificações no iPhone

1. No Safari do iPhone (iOS 16.4+), compartilhe a página do Feito e toque em **Adicionar à Tela de Início**.
2. Abra o app **pelo ícone da tela inicial** (modo instalado/standalone).
3. Toque no ícone de **Ajustes** (engrenagem no topo) e ative o interruptor **Lembrete diário**.
4. Permita as notificações quando o iOS solicitar.
5. Toque em **Enviar teste agora** para confirmar o recebimento.

## Lembrete diário

- **Variáveis necessárias:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` e `SUPABASE_SERVICE_ROLE_KEY` (as quatro últimas exclusivas do servidor).
- **Horário:** agendado em `vercel.json` para `0 11 * * *` (11h UTC = 7h em `America/Campo_Grande`; no plano Hobby a Vercel pode disparar em qualquer momento dentro dessa hora).
- **Como testar sem enviar (`?dry=1`):**
  ```bash
  curl -H "Authorization: Bearer SEU_CRON_SECRET" "http://localhost:3000/api/lembrete?dry=1"
  ```
- **Como desligar:** remova o bloco `"crons"` de `vercel.json` e faça um novo deploy.

## Privacidade

Na faixa gratuita, o Google pode usar os textos enviados ao Gemini para melhorar seus produtos. Evite dados sensíveis (números de conta, saldos, documentos) ao descrever suas tarefas.
