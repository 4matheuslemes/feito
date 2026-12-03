# Feito ✅

**Escreva o que você precisa fazer — o Feito entende, organiza e te lembra.**

O Feito é um app pessoal de organização (PWA) que transforma texto em linguagem natural em tarefas com data e hora, usando IA. Além das tarefas, ele cuida da agenda, das finanças pessoais e dos hábitos — tudo num só lugar, pensado para o uso diário no celular.

🔗 **No ar:** [checkfeito.vercel.app](https://checkfeito.vercel.app/) *(acesso com login)*

![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

---

## 📌 Sobre o projeto

Quem usa lista de tarefas conhece o atrito: abrir o app, preencher título, data, hora, recorrência… O Feito elimina essa etapa. Você escreve como falaria — *"pagar o cartão dia 10, academia seg/qua/sex, revisar o orçamento sexta"* — e a IA (Groq) interpreta o texto e gera os itens já datados. O uso diário é simples: abrir o app, ver o que é de hoje e marcar como feito.

O projeto nasceu como ferramenta pessoal e cresceu para cobrir o restante da organização do dia a dia: contas e finanças, hábitos e metas de longo prazo (a área de Sonhos).

## ✨ Funcionalidades

**Tarefas e IA**
- Criação em linguagem natural interpretada por IA (Groq, via API REST) ou manual
- Itens únicos, séries semanais, hábitos e contas mensais recorrentes
- Tela **Hoje**: itens do dia, progresso, atrasados e atalho para adiar
- **Agenda** completa, com busca e filtros
- Etiquetas personalizáveis (8 cores e 20 ícones)

**Finanças pessoais**
- Entradas e saídas com previsto × realizado
- Planos com projeção acumulada de saldo e gráfico
- Check-in semanal: saldo real × projetado
- Contas mensais com geração automática 3 meses à frente
- Dívidas e parcelamentos, com cálculo de quitação antecipada
- Gastos por etiqueta, com limites mensais
- **Modo discreto**, que mascara os valores na tela

**Hábitos e metas**
- Hábitos com metas semanais (1–7× por semana), sequências (streaks) e gráfico das últimas 8 semanas
- Área de **Sonhos**: metas quebradas em etapas checáveis, com atalho na tela inicial

**Plataforma**
- PWA mobile-first (instalável, largura otimizada para celular)
- Lembrete diário por **Web Push** (cron às 7h, horário de Campo Grande/MS), com selo no ícone do app
- Login por e-mail/senha ou link mágico por e-mail (Supabase Auth)
- Exportação dos dados em JSON/CSV
- Interface em português (pt-BR)

## 🛠️ Tecnologias

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 16 (App Router) + React 19 |
| Linguagem | TypeScript |
| Estilização | Tailwind CSS v4 |
| Banco de dados e autenticação | Supabase (PostgreSQL + Auth, com PLpgSQL) |
| IA | Groq via API REST (endpoint compatível com OpenAI) |
| Notificações | Web Push (`web-push`, chaves VAPID) + cron da Vercel |
| Validação | Zod |
| Testes | Vitest |
| Deploy | Vercel (região São Paulo — gru1) |

## 🚀 Como rodar localmente

### Pré-requisitos

- Node.js 18 ou superior
- Uma conta no [Supabase](https://supabase.com/) (plano gratuito basta)
- Uma chave de API da [Groq](https://console.groq.com/keys) (gratuita)

### Passo a passo

```bash
# 1. Clone o repositório
git clone https://github.com/4matheuslemes/feito.git
cd feito

# 2. Instale as dependências
npm install

# 3. Configure as variáveis de ambiente
cp .env.local.example .env.local
# ...e preencha os valores no .env.local (veja a tabela abaixo)

# 4. Crie as tabelas no Supabase
# No painel do seu projeto Supabase, abra o SQL Editor e execute o conteúdo de supabase/schema.sql

# 5. Rode o projeto
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

### Variáveis de ambiente

| Variável | Para que serve |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública (anon) do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço do Supabase (somente servidor) |
| `GROQ_API_KEY` | Chave da API da Groq |
| `GROQ_MODEL` | Modelo de IA (padrão: `gpt-oss-20b`) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Chave pública VAPID (Web Push) |
| `VAPID_PRIVATE_KEY` | Chave privada VAPID (somente servidor) |
| `VAPID_SUBJECT` | Contato do remetente das notificações (ex.: `mailto:voce@email.com`) |
| `CRON_SECRET` | Segredo que protege a rota do lembrete diário |
| `NEXT_PUBLIC_APP_URL` | URL pública do app (ex.: `https://checkfeito.vercel.app`) |

> ⚠️ Nunca suba o `.env.local` preenchido para o GitHub. O repositório traz o `.env.local.example` apenas com os nomes das variáveis.

### Outros comandos

```bash
npm test        # roda os testes (Vitest)
npm run build   # build de produção
```

## 📂 Estrutura do projeto

```
feito/
├── app/                  # Rotas do Next.js (App Router)
│   └── (app)/            # Área logada: hoje, tarefas, agenda, finanças, hábitos, sonhos...
├── lib/                  # Cliente da IA (Groq), clientes Supabase e utilitários
├── supabase/
│   └── schema.sql        # Estrutura do banco de dados
├── public/               # Manifesto e ícones do PWA
└── vercel.json           # Cron do lembrete diário (0 11 * * * UTC)
```

## 📱 Notificações no iPhone

Para receber os lembretes no iPhone, instale o PWA: abra o app no Safari → **Compartilhar** → **Adicionar à Tela de Início**. As notificações push no iOS só funcionam para apps instalados dessa forma.

## 🔒 Privacidade

O Feito é um app de uso pessoal: cada usuário acessa apenas os próprios dados (autenticação e regras do Supabase), e o modo discreto permite esconder valores financeiros em ambientes compartilhados.

## 📸 Screenshots

<!-- Adicione aqui capturas de tela do app (ex.: pasta docs/screenshots/): tela Hoje, criação com IA, finanças e hábitos. -->

| Hoje | Criação com IA | Finanças |
|---|---|---|
| *(em breve)* | *(em breve)* | *(em breve)* |

---

Desenvolvido por **Matheus Lemes** — [GitHub](https://github.com/4matheuslemes) · [LinkedIn](https://www.linkedin.com/in/4matheuslemes) · [Portfólio](https://molemes.vercel.app/)
