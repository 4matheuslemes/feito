# Feito

**Organização pessoal em um só lugar: tarefas com criação por IA, agenda, finanças pessoais, hábitos e sonhos em um PWA mobile-first.**

[![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20Auth-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://checkfeito.vercel.app/)

Aplicação no ar: [checkfeito.vercel.app](https://checkfeito.vercel.app/) *(tela de login — uso pessoal com isolamento por conta via RLS)*

---

## Sobre o projeto

No dia a dia, acompanhar compromissos, contas recorrentes, parcelamentos, hábitos e metas pessoais costuma exigir vários aplicativos separados que não conversam entre si.

O **Feito** resolve essa fragmentação em um único PWA mobile-first (largura focada em `600px`) com interface baseada no **Material Design 3**. A arquitetura é **local-first em memória com snapshot em `localStorage` e mutações otimistas com rollback**, garantindo resposta imediata na interface enquanto sincroniza com o PostgreSQL no Supabase.

**Público-alvo:** uso pessoal (conta individual autenticada), em português (`pt-BR`), focado em agilidade no registro diário e clareza financeira.

---

## Screenshots

<!--
  Substitua os caminhos abaixo pelos prints reais do app (salve em `docs/screenshots/`).
  Sugestão em viewport mobile (~390x844):
  1. Home ("Hoje")
  2. Criação em linguagem natural com rascunhos da IA (/criar)
  3. Detalhe de Plano financeiro com gráfico SVG de saldo (/planos/[id])
  4. Gastos e limites (/gastos) ou Sonhos (/sonhos)
-->

| Tela inicial (Hoje) | Criação com IA | Planos e gráfico de saldo | Sonhos e etapas |
| :---: | :---: | :---: | :---: |
| ![Tela inicial do Feito](docs/screenshots/home.png) | ![Criação de tarefas por IA](docs/screenshots/criar-ia.png) | ![Detalhe do plano financeiro](docs/screenshots/planos.png) | ![Lista de sonhos com passos](docs/screenshots/sonhos.png) |

---

## Funcionalidades

### Tarefas e Criação com IA
- **Entrada em linguagem natural (`/criar`):** descreva tarefas, gastos, hábitos ou contas mensais em texto livre (até 500 caracteres) e a API da Groq gera rascunhos estruturados e editáveis antes da confirmação, validados com Zod.
- **Visão "Hoje" (`/`):** progresso do dia, itens atrasados com adiamento rápido para hoje, lista do dia, prévia dos próximos 6 dias, hábitos ativos e atalhos para o plano em destaque e para sonhos.
- **Gestão diária:** criação manual, edição completa, adiamento individual ou em lote, exclusão de item único ou série semanal e desfazer exclusão via snackbar.

### Agenda e Organização
- **Agenda completa (`/agenda`):** navegação por Mês -> Semana -> Dia, busca normalizada (ignora acentos e maiúsculas), filtros por status e etiqueta, atalho "Ir para hoje" e expandir/recolher tudo.
- **Etiquetas (`/etiquetas`):** categorias personalizáveis com 8 cores tonais (Material Design 3), 20 ícones SVG inline e contagem de vínculos.

### Finanças Pessoais
- **Previsto x Realizado:** itens podem carregar valor de entrada ou saída; ao marcar como feito, registra o valor pago com correção rápida sem sobrescrever o valor previsto.
- **Planos financeiros (`/planos`, `/planos/[id]`):** acompanhamento por período com saldo inicial, entradas, saídas, saldo projetado, saldo realizado, economia acumulada e gráfico SVG de evolução do saldo.
- **Check-in semanal (`/checkin`):** conferência periódica (domingo/segunda) comparando o saldo real da conta contra o projetado e realizado, com observação e histórico.
- **Contas mensais (`/contas`):** regras recorrentes com geração automática 3 meses à frente e ajuste de vencimento em meses curtos.
- **Parcelamentos e dívidas (`/parcelamentos`):** geração automática de parcelas, saldo devedor e **quitação antecipada atômica** via função RPC no PostgreSQL (`quitar_parcelamento`) com cálculo de desconto/economia.
- **Gastos e limites (`/gastos`):** visão mensal de saídas agrupadas por etiqueta comparando pago e previsto frente ao limite mensal definido.

### Hábitos e Sonhos
- **Hábitos (`/habitos`):** metas semanais (1 a 7x/semana), cálculo de sequência atual e melhor sequência, e histórico das últimas 8 semanas.
- **Sonhos (`/sonhos`):** cadastro de planos pessoais com descrição, valor estimado, prazo, etiqueta e checklist interno de etapas checáveis, com seção recolhível de sonhos realizados.

### PWA, Privacidade e Dados
- **PWA instalável:** manifesto configurado, suporte a iOS Safari standalone, tema claro/escuro/sistema e ícones SVG inline.
- **Modo discreto:** mascara valores monetários em toda a interface com um toque no cabeçalho.
- **Web Push e App Badge:** lembrete diário via Vercel Cron (`/api/lembrete`) com atualização do selo no ícone do app (Badging API).
- **Exportação:** backup local dos dados em **JSON** e **CSV**.

---

## Tecnologias

| Camada | Tecnologias |
| :--- | :--- |
| **Framework e UI** | Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript 5 (`strict`) |
| **Estilização** | Tailwind CSS v4, Material Design 3 (tokens CSS), `next-themes`, SVGs inline |
| **Banco e Auth** | Supabase (PostgreSQL, PostgREST, Auth e-mail/senha + magic link, RLS e RPC) |
| **IA e Validação** | Groq API (REST OpenAI-compatible) + Zod 4 |
| **PWA e Push** | Service Worker (`public/sw.js`), Web Push (`web-push` + VAPID), Badging API |
| **Testes e Lint** | Vitest 4 (107 testes unitários), ESLint 9 |
| **Deploy** | Vercel (região `gru1` — São Paulo) + Vercel Cron |

---

## Como rodar localmente

### Pré-requisitos
- **Node.js** 20+ e **npm**
- Projeto criado no [Supabase](https://supabase.com/)
- Chave de API da [Groq](https://console.groq.com/)
- *(Opcional)* Chaves VAPID para testar Web Push localmente (`npx web-push generate-vapid-keys`)

### Passo a passo

1. Clone o repositório e instale as dependências:
```bash
git clone https://github.com/4matheuslemes/feito.git
cd feito
npm install
```

2. Crie o schema no Supabase executando o arquivo `supabase/schema.sql` no **SQL Editor** do seu projeto (cria as 12 tabelas, constraints, índices, políticas de RLS e a RPC `quitar_parcelamento`).

3. Configure as variáveis de ambiente copiando o exemplo e preenchendo seus valores:
```bash
cp .env.local.example .env.local
```

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL="https://seu-projeto.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="sua-chave-anon-publica"
SUPABASE_SERVICE_ROLE_KEY="sua-chave-service-role-apenas-servidor"

# IA (Groq)
GROQ_API_KEY="sua-chave-groq"
GROQ_MODEL="gpt-oss-20b"

# Web Push (VAPID) e Cron
NEXT_PUBLIC_VAPID_PUBLIC_KEY="sua-chave-vapid-publica"
VAPID_PRIVATE_KEY="sua-chave-vapid-privada"
VAPID_SUBJECT="mailto:seu-email@exemplo.com"
CRON_SECRET="segredo-aleatorio-para-o-cron"
```

4. Inicie o servidor de desenvolvimento:
```bash
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

### Scripts disponíveis
```bash
npm test       # Executa os testes unitários (Vitest)
npm run lint   # Executa o ESLint
npm run build  # Valida e gera o build de produção
```

---

## Estrutura do projeto

```text
feito/
├── app/
│   ├── (app)/                # Rotas autenticadas (Hoje, Agenda, Criar, Planos, Check-in,
│   │                         # Hábitos, Contas, Parcelamentos, Gastos, Etiquetas, Sonhos, Senha)
│   ├── api/
│   │   ├── interpretar/      # Interpretação em linguagem natural via Groq + Zod
│   │   └── lembrete/         # Cron diário de Web Push e endpoint de teste
│   ├── auth/callback/        # Callback de autenticação (Magic Link)
│   ├── login/                # Tela pública de login
│   ├── globals.css           # Tokens Material Design 3 e tipografia
│   └── manifest.ts           # Manifesto PWA
├── components/
│   ├── tasks-store/          # Store modularizado (types, snapshot, reducer, runtime, sync e actions)
│   ├── tasks-provider.tsx    # Orquestrador do estado local-first e sincronização
│   └── *.tsx                 # Views, bottom sheets/modais e ícones SVG inline
├── lib/                      # Regras de negócio puras + testes unitários (*.test.ts)
├── public/                   # Ícones PWA e Service Worker (sw.js)
├── supabase/
│   └── schema.sql            # Schema de produção completo (tabelas, índices, RLS e RPC)
├── DESIGN.md                 # Especificação do Design System Material 3
├── proxy.ts                  # Renovação de sessão Supabase e proteção de rotas
├── vitest.config.ts          # Configuração do Vitest
└── vercel.json               # Região de deploy e Vercel Cron
```

---

## Autor

Desenvolvido por **Matheus de Oliveira Lemes** — [GitHub](https://github.com/4matheuslemes).
