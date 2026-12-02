# Onboarding Técnico — Feito (`checklist-app`)

Documento de referência factual gerado a partir da inspeção direta do código-fonte, configurações e histórico Git do repositório.

---

# 1. Visão Geral e Stack

## Objetivo e Uso Principal
O **Feito** (`checklist-app`) é um PWA (mobile-first, largura máxima `600px`) de **organização pessoal combinando checklist diário/agenda, finanças pessoais e rastreamento de hábitos**. Com base no que está efetivamente implementado:
- **Tarefas e Agenda**: criação em linguagem natural interpretada por IA (Groq) ou manual, suportando itens únicos, séries semanais, hábitos e contas mensais recorrentes; visualização focada em "Hoje" (`/`) e calendário completo com busca e filtros (`/agenda`).
- **Gestão Financeira Pessoal**: itens podem carregar valor monetário (`entrada` ou `saida`) e `valor_pago` (previsto × realizado); organização em **Planos** com projeção acumulada de saldo e gráfico SVG (`/planos`, `/planos/[id]`), **Check-in semanal** comparando saldo real da conta vs. projetado (`/checkin`), **Contas mensais** com geração automática 3 meses à frente (`/contas`), **Dívidas e parcelamentos** com quitação antecipada via RPC (`/parcelamentos`), e **Gastos por etiqueta com limites mensais** (`/gastos`).
- **Hábitos e Etiquetas**: metas semanais (1–7x/semana) com cálculo de sequência atual/melhor e gráfico de 8 semanas (`/habitos`), além de taxonomia customizável com 8 cores tonais e 20 ícones (`/etiquetas`).
- **PWA, Privacidade e Exportação**: modo discreto que mascara valores monetários na UI, notificações Web Push diárias via cron + badge no ícone (Badging API), e exportação local completa em JSON/CSV.

Público/uso: **uso pessoal (single-user por conta autenticada)**, com interface inteiramente em `pt-BR`, projetado para instalação na tela inicial (incluindo suporte explícito a iOS Safari PWA standalone).

## Stack Exata e Versões
Extraída de `package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs` e `app/globals.css`:

| Camada | Tecnologia / Biblioteca | Versão (`package.json`) | Observações de Configuração |
| :--- | :--- | :--- | :--- |
| Framework | Next.js (App Router) | `16.4.5` | `cacheComponents: true`, `partialPrefetching: true`, `proxy.ts` substituindo `middleware.ts` |
| UI Runtime | React / React DOM | `19.3.0` | React JSX transform (`react-jsx`) |
| Linguagem | TypeScript | `^5` (`@types/node ^20`, `@types/react ^19`) | `strict: true`, `target: ES2017`, `moduleResolution: bundler`, alias `@/*` |
| Estilização | Tailwind CSS + `@tailwindcss/turbopack` | `^4` | Tokens Material Design 3 via CSS custom properties + `@theme inline` em `app/globals.css` |
| Tema | `next-themes` | `^0.4.6` | Atributo `data-theme`, `defaultTheme="system"`, `enableSystem` |
| Tipografia | Google Fonts (`Roboto`) via `next/font/google` | Embutido no Next | Pesos `400`, `500`, `700`; variável `--font-roboto` |
| Banco e Auth | `@supabase/supabase-js` + `@supabase/ssr` | `^2.119.0` / `^0.12.7` | Acesso direto via PostgREST (sem ORM); sessão em cookies HTTP renovada em `proxy.ts` |
| Validação | `zod` | `^4.6.7` | Usado na validação de entrada/saída de `/api/interpretar` (`lib/schemas.ts`) |
| Web Push | `web-push` (+ `@types/web-push`) | `^4.0.0` (`^3.6.4`) | Envio de notificações VAPID no servidor (`/api/lembrete` e `/api/lembrete/teste`) |
| IA (LLM) | Groq API REST (`fetch` nativo) | N/A (HTTP direto) | Endpoint OpenAI-compatible em `lib/gemini.ts` (sem SDK externo) |
| Ícones | SVGs inline (Material Symbols Rounded) | Inline | `lucide-react` (`^1.70.0`) está em `dependencies`, mas **não é importado em nenhum arquivo** |
| Lint | ESLint + `eslint-config-next` | `^9` / `16.4.5` | Flat config (`eslint.config.mjs`) com `core-web-vitals` e `typescript` |

## Scripts Disponíveis e Alvo de Deploy
De `package.json`:
- `dev`: `next dev`
- `build`: `next build`
- `start`: `next start`
- `lint`: `eslint`
- `test`: **[NÃO ENCONTRADO NO REPO]** (nenhum framework de testes ou script `test` configurado).

**Alvo de deploy**: **Vercel**, confirmado por `vercel.json`:
- Região: `gru1` (São Paulo).
- Vercel Cron: `GET /api/lembrete` agendado para `0 11 * * *` (11h UTC = 07h em `America/Campo_Grande`).

---

# 2. Estrutura de Pastas (Filtrada)

```text
checklist-app/
├── app/
│   ├── (app)/
│   │   ├── agenda/page.tsx
│   │   ├── checkin/page.tsx
│   │   ├── contas/page.tsx
│   │   ├── criar/page.tsx
│   │   ├── definir-senha/page.tsx
│   │   ├── etiquetas/page.tsx
│   │   ├── gastos/page.tsx
│   │   ├── habitos/page.tsx
│   │   ├── parcelamentos/page.tsx
│   │   ├── planos/
│   │   │   ├── [id]/page.tsx
│   │   │   └── page.tsx
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── api/
│   │   ├── interpretar/route.ts
│   │   └── lembrete/
│   │       ├── route.ts
│   │       └── teste/route.ts
│   ├── auth/callback/route.ts
│   ├── login/page.tsx
│   ├── apple-icon.png
│   ├── globals.css
│   ├── icon.svg
│   ├── layout.tsx
│   └── manifest.ts
├── components/              # 48 arquivos .tsx (views, sheets modais, providers, UI M3)
├── lib/
│   ├── supabase/
│   │   ├── client.ts
│   │   └── server.ts
│   ├── checkin.ts
│   ├── dates.ts
│   ├── export.ts
│   ├── gastos.ts
│   ├── gemini.ts
│   ├── habits.ts
│   ├── installments.ts
│   ├── money.ts
│   ├── plans.ts
│   ├── recurrence.ts
│   ├── saldo-series.ts
│   ├── schemas.ts
│   └── types.ts
├── public/
│   ├── icons/               # icon-192.png, icon-512.png, icon-maskable-512.png
│   ├── favicon.ico
│   ├── feito-mark.svg
│   └── sw.js
├── DESIGN.md
├── README.md
├── .env.local.example
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── proxy.ts
├── tsconfig.json
└── vercel.json
```

### Papel de cada pasta/arquivo principal
- `app/`: rotas do Next.js App Router, layout raiz (`Roboto`, `ThemeProvider`, viewport/metadata PWA), CSS global M3 e manifesto Web App.
- `app/(app)/`: route group autenticado que compartilha o shell (`PrivacyProvider`, `TasksProvider`, `ServiceWorkerRegistrar`, `AppBadge`, `AppHeader`, `FloatingNav`, `CorrectPaidHost`) e hospeda todas as 12 páginas do app (wrappers finos para Client Components).
- `app/api/`: Route Handlers server-side para interpretação via IA (`/api/interpretar`) e disparo de Web Push (`/api/lembrete`, `/api/lembrete/teste`).
- `app/auth/callback/`: callback OAuth/Magic Link do Supabase (`exchangeCodeForSession`).
- `app/login/`: tela pública de autenticação (e-mail/senha ou magic link).
- `components/`: toda a camada de UI, modais/bottom sheets via `createPortal`, hooks e o store central client-side (`tasks-provider.tsx` + `use-tasks.tsx`).
- `lib/`: lógica de domínio pura (sem React), tipagens centralizadas (`types.ts`), schemas Zod (`schemas.ts`), cliente Groq (`gemini.ts`) e factories Supabase (`lib/supabase/`).
- `public/`: Service Worker (`/sw.js`) para Web Push + Badging API e ícones estáticos do PWA.
- `proxy.ts`: interceptor de requisições do Next.js 16 que renova a sessão Supabase e protege rotas.
- `DESIGN.md`: especificação rigorosa do Design System Material 3 e das funcionalidades das telas.

---

# 3. Arquitetura, Rotas e Fluxos Principais

## Arquitetura Geral
- **Local-first em memória + snapshot em `localStorage`**: todas as telas dentro de `app/(app)` são renderizadas a partir de um único store client-side (`TasksProvider`, 3.918 linhas em `components/tasks-provider.tsx`). Telas não fazem `fetch` próprio ao montar (exceto `DeleteSheet`, ver seção 7).
- **Hidratação e revalidação**: no `useLayoutEffect`, o store lê o snapshot salvo em `localStorage` (`feito:dados:<userId>`, `SNAPSHOT_VERSION = 9`) antes do primeiro paint. Em seguida, dispara `revalidate()` carregando **9 tabelas do Supabase em paralelo** (`Promise.all`), mesclando dados preservando identidades de objeto (`mergeById`) e protegendo IDs com mutações em andamento/recentes (`pendingRef` + `touchedRef`). Revalida ao retornar à aba/foco se passaram `>= 30s`.
- **Mutações otimistas**: quase todas as escritas atualizam o reducer imediatamente, serializam chamadas por ID (`enqueue`), gravam diretamente no Supabase pelo navegador via `@supabase/ssr` + RLS, e revertem com snackbar (`useToast`) em caso de erro.
- **Autenticação/Proteção**: `proxy.ts` executa `supabase.auth.getUser()` em toda rota casada pelo `matcher`. Redireciona anônimos para `/login` (exceto `/login`, `/auth/callback` e `/api/*`) e redireciona autenticados de `/login` para `/`.

## Páginas e Rotas

| Rota | Arquivo | Acesso | Responsabilidade |
| :--- | :--- | :--- | :--- |
| `/login` | `app/login/page.tsx` | Pública (redireciona para `/` se autenticado) | Login com e-mail/senha (`signInWithPassword`) ou magic link (`signInWithOtp`). |
| `/auth/callback` | `app/auth/callback/route.ts` | Pública | Troca `?code=` por sessão Supabase (`exchangeCodeForSession`) e redireciona para `/` ou `/login?erro=link`. |
| `/` | `app/(app)/page.tsx` | Autenticada | Home "Hoje": check-in pendente, progresso do dia, atrasados (com "Adiar para hoje"), itens de hoje, até 3 hábitos ativos, próximos 6 dias recolhíveis, plano em destaque e resumo financeiro de 7 dias. |
| `/agenda` | `app/(app)/agenda/page.tsx` | Autenticada | Visão cronológica completa (Mês → Semana recolhida → Dia), busca normalizada (NFD) por título, filtro por status/etiqueta, "Ir para hoje" e expandir/recolher tudo. |
| `/criar` | `app/(app)/criar/page.tsx` | Autenticada | Entrada em linguagem natural (até 500 chars) → chamada à IA → revisão/edição de rascunhos (`unica`, `semanal`, `habito`, `mensal`) → persistência. |
| `/planos` | `app/(app)/planos/page.tsx` | Autenticada | Lista de planos (ativos ordenados por `data_fim`, encerrados depois), progresso, contagem regressiva, saldo projetado final e criação via `PlanSheet`. |
| `/planos/[id]` | `app/(app)/planos/[id]/page.tsx` | Autenticada | Detalhe do plano: totais (inicial, entradas, saídas, projetado, realizado, projeção atualizada, economia), gráfico `SaldoChart`, histórico de check-ins, semanas expansíveis com `WeekSummary` + `DayCard`, edição/exclusão. |
| `/checkin` | `app/(app)/checkin/page.tsx` | Autenticada | Check-in semanal (`?semana=&plano=`): pendentes até fim da semana (marcar ou adiar), saldo real na conta, comparação ao vivo (projetado × realizado × informado), observação e histórico dos últimos 8 check-ins. |
| `/habitos` | `app/(app)/habitos/page.tsx` | Autenticada | Gestão de hábitos ativos/arquivados/encerrados, sequência atual, melhor sequência, mini-gráfico de 8 semanas e CRUD via `HabitoSheet`. |
| `/contas` | `app/(app)/contas/page.tsx` | Autenticada | Gestão de contas mensais (`recorrencias`): ativar/pausar switch, próxima ocorrência, criação/edição/exclusão via `ContaSheet`. |
| `/parcelamentos` | `app/(app)/parcelamentos/page.tsx` | Autenticada | Gestão de dívidas/parcelamentos: total devido, economia em descontos, lista de abertos e seção recolhível "Quitados", criação (`ParcelamentoSheet`), detalhe/quitação antecipada (`ParcelamentoDetailSheet`). |
| `/gastos` | `app/(app)/gastos/page.tsx` | Autenticada | Gastos mensais de saída agrupados por etiqueta (navegação mês a mês), barras pago/previsto vs. limite mensal e folha `GastoEtiquetaSheet` para definir/remover limite e ver itens. |
| `/etiquetas` | `app/(app)/etiquetas/page.tsx` | Autenticada | CRUD de etiquetas (nome, 8 cores tonais, 20 ícones) com contagem de itens vinculados (`EtiquetaSheet`). |
| `/definir-senha` | `app/(app)/definir-senha/page.tsx` | Autenticada | Definição/alteração de senha (`supabase.auth.updateUser({ password })`, mínimo 10 caracteres). Oculta `FloatingNav`. |

*(Não existem Server Actions nem Supabase Edge Functions no repositório.)*

## API Routes e Serviços de Backend

| Endpoint | Arquivo | Método | Auth | Entrada Esperada | Saída Esperada | Responsabilidade |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/interpretar` | `app/api/interpretar/route.ts` | `POST` | Cookie de sessão Supabase (`getUser()`) → `401` | JSON `{ texto: string (1..500), hoje: "YYYY-MM-DD", etiquetas?: string[] (max 30, cada 1..40) }` | `200 { itens: InterpretedItem[] }` ou `400/401/422/429/502 { error: string }` | Chama Groq (`lib/gemini.ts`) com até 2 tentativas, limpa markdown/JSON, valida/normaliza com Zod (`lib/schemas.ts`), valida limites (`<= 366` itens em semanais; `data_fim >= hoje` em hábitos/mensais). |
| `/api/lembrete` | `app/api/lembrete/route.ts` | `GET` | Header `Authorization: Bearer <CRON_SECRET>` com `timingSafeEqual` → `401` (excluído do `proxy.ts`) | Query opcional `?dry=1` | `200 { usuarios, enviados, pulados, removidos, falhas, ... }` ou `401/500` | Job diário (Vercel Cron). Usa Supabase `service_role`, agrupa `push_subscriptions` por usuário, calcula contagens de hoje/atrasados/hábitos/check-in (fuso `America/Campo_Grande`), garante idempotência diária via insert em `lembretes_log` (tratando `23505`), envia Web Push (`TTL: 6h`), limpa endpoints `404/410` e reverte log se nenhuma entrega teve sucesso com outros erros. |
| `/api/lembrete/teste` | `app/api/lembrete/teste/route.ts` | `POST` | Cookie de sessão Supabase (`getUser()`) → `401` | Sem body | `200 { enviados, removidos, falhas }` ou `401/429/500 { error: string }` | Envia notificação push de teste para todas as assinaturas do usuário autenticado (rate limit in-memory de 10s/usuário) e remove assinaturas `404/410`. |
| `/auth/callback` | `app/auth/callback/route.ts` | `GET` | Pública | Query `?code=<pkce_code>` | Redirect `307` para `/` ou `/login?erro=link` | Conclui login por Magic Link trocando o `code` por cookies de sessão Supabase. |

## Fluxos de Negócio Centrais (UI → Validação/API → Persistência)

### 1. Criação em Linguagem Natural (`/criar`)
1. Usuário digita texto livre (`<= 500` chars) em `CreateForm` (`components/create-form.tsx`) e aciona **Interpretar**.
2. UI envia `POST /api/interpretar` com `{ texto, hoje: todayISO(), etiquetas: nomes }`.
3. O Route Handler autentica o usuário, valida entrada via `interpretRequestSchema` (Zod), chama `callGemini` (`lib/gemini.ts` → API REST da Groq, timeout 15s, até 2 tentativas) e normaliza o JSON com `parseInterpretation` (`lib/schemas.ts`), fazendo matching case/accent-insensitive de etiquetas e aplicando fallbacks (`mensal` sem dia vira `unica`; `habito` sem meta vira `semanal`).
4. Na fase `preview`, a UI converte cada item em `Draft` editável (se a API falhar, cai automaticamente em rascunho manual em branco com alerta de erro). `computeDates()` valida datas, valores (`parseMoney`) e teto de `366` ocorrências por série semanal.
5. Ao clicar em **Confirmar e salvar**:
   - Itens `unica` e expansões de `semanal` (com `serie_id = crypto.randomUUID()`) são inseridos diretamente em `public.tarefas` via `createClient().from("tarefas").insert(rows).select()` e adicionados ao store via `addMany()`.
   - Rascunhos `habito` chamam `addHabito()` (inserção otimista em `public.habitos`).
   - Rascunhos `mensal` chamam `addRecorrencia()` (inserção otimista em `public.recorrencias`, seguida de `generateRecorrencias()`).
   - O formulário reseta e redireciona para `/`.

### 2. Marcar Item como Feito e Previsto × Realizado (`TaskItem` / `TasksProvider` / `CorrectPaidHost`)
1. Ao clicar no checkbox em `TaskItem`, `HomeView`, `AgendaView`, `CheckinView` ou `ParcelamentoDetailSheet`, chama-se `toggle(task)` em `TasksProvider`.
2. O store calcula na mesma atualização:
   - Se marcando: `feito = true`, `feito_em = today`, e se o item tiver valor e `valor_pago == null`, define `valor_pago = valor`.
   - Se desmarcando: `feito = false`, `feito_em = null`, `valor_pago = null`.
3. O reducer aplica otimisticamente e, se marcado com valor, exibe snackbar por 6s (`"Pago R$ ..."` ou `"Recebido R$ ..."`) com botão **"Corrigir"**.
4. A gravação em `public.tarefas` (`UPDATE ... WHERE id = ...`) é enfileirada por `task.id` (`enqueue`). Se falhar, o `guard: { feito: next }` garante rollback apenas se o usuário não clicou de novo.
5. Se o usuário clicar em **"Corrigir"**, `correctingTaskId` é setado → `CorrectPaidHost` abre `EditTaskSheet` com `focusPaid={true}` focando o campo `valor_pago`. O novo valor é salvo via `updateTask()` sem alterar o valor previsto (`valor`), alimentando `valorEfetivo()`, `saldoRealizado()`, `projecaoAtualizada()`, `economiaTotal()`, `SaldoChart` e `GastosView`.

### 3. Geração Automática de Contas Mensais (`recorrencias` → `tarefas`)
1. Após cada `revalidate()` bem-sucedido e após `addRecorrencia` ou `updateRecorrencia` (quando `ativo = true`), `TasksProvider` invoca `generateRecorrencias()` (trava single-flight via `generatingPromiseRef` + fila de reexecução `rerunGenerationRef`).
2. Calcula `limitISO = horizonte(today)` (último dia do mês de `hoje + 3 meses`). Para cada regra ativa onde `gerado_ate == null || gerado_ate < limitISO`, gera datas via `ocorrenciasMensais()` ajustando dias inexistentes (`diaEfetivo`: 31 → 30/28/29).
3. Executa `upsert` em `public.tarefas` com `onConflict: "recorrencia_id,data", ignoreDuplicates: true`, busca as linhas geradas e mescla no reducer; em seguida atualiza `recorrencias.gerado_ate = limitISO`.
4. Editar metadados (`titulo`, `valor`, `tipo`, `plano_id`, `etiqueta_id`) propaga para tarefas futuras pendentes (`feito = false AND data >= today`). Editar agenda (`dia_do_mes`, `data_inicio`, `data_fim`) apaga pendentes futuras, recua `gerado_ate` e dispara nova geração.

### 4. Parcelamentos e Quitação Antecipada (`/parcelamentos`)
1. Criar parcelamento (`addParcelamento`): gera UUID do parcelamento e de todas as parcelas de `numero_inicial` até `total_parcelas` (`gerarParcelas`), atualiza store otimisticamente, insere em `public.parcelamentos` e faz `upsert` das parcelas em `public.tarefas` em lotes de `200` (`onConflict: "parcelamento_id,parcela_numero", ignoreDuplicates: true`). Em falha, tenta limpeza best-effort no banco e reverte o store.
2. Quitação antecipada (`ParcelamentoDetailSheet` → `quitarParcelamento`): usuário informa `valorPago` e `dataISO` (com cálculo ao vivo de economia/acréscimo). Otimisticamente, a primeira parcela pendente vira `"<Título> (quitação)"` paga com `valor = soma_pendentes` e `valor_pago = valorPago`, as demais pendentes são removidas, e `quitado_em`/`valor_quitacao` são gravados no parcelamento.
3. Persiste via RPC atômica `supabase.rpc("quitar_parcelamento", { p_id, p_valor, p_data })`. Em sucesso, chama `revalidate()` para reconciliar exatamente com o que a função SQL gravou; em erro, reverte o estado local.

### 5. Lembrete Diário via Web Push e Check-in Semanal
1. Usuário em modo PWA standalone ativa o switch em `PushSettings` (`components/push-settings.tsx`): solicita `Notification.requestPermission()`, inscreve no `PushManager` com `NEXT_PUBLIC_VAPID_PUBLIC_KEY` e faz `upsert` em `public.push_subscriptions` (`onConflict: "endpoint"`). O `ServiceWorkerRegistrar` também sincroniza a assinatura em silêncio ao abrir o app.
2. Diariamente às 11h UTC (Vercel Cron), `GET /api/lembrete` lê `push_subscriptions`, conta tarefas pendentes de hoje/atrasadas, hábitos pendentes para hoje (`habitosParaHoje`) e, aos domingos/segundas, verifica se algum plano ativo com valor está sem check-in (`semanaDoCheckin`).
3. Insere em `public.lembretes_log (user_id, data)` (unique constraint evita envio duplicado no mesmo dia), envia payload JSON (`{ title, body, url: "/", badge }`) via `web-push`.
4. `public/sw.js` recebe o evento `push`, exibe a notificação e atualiza o selo do app (`navigator.setAppBadge(badge)`). Ao abrir o app, `AppBadge` mantém o selo sincronizado com tarefas pendentes de hoje + atrasadas.

---

# 4. Banco de Dados e Tipagens

## Acesso ao Banco
- **Cliente**: `@supabase/supabase-js` via `@supabase/ssr` (PostgREST direto, **sem ORM**).
  - Browser singleton: `lib/supabase/client.ts` (`createBrowserClient` com `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Usado em `TasksProvider`, `CreateForm`, `DeleteSheet`, `PushSettings`, `LoginForm`, `SetPasswordForm`, `AppHeader`.
  - Server per-request: `lib/supabase/server.ts` (`createServerClient` usando `cookies()` do `next/headers`). Usado em `/api/interpretar`, `/api/lembrete/teste` e `/auth/callback`.
  - Server admin (service role, bypass RLS): instanciado diretamente em `app/api/lembrete/route.ts` com `SUPABASE_SERVICE_ROLE_KEY`.
- **Números `numeric` do Postgres**: tratados defensivamente como `number | string` em todos os mappers (`mapTaskRow`, `mapPlanRow`, `mapRecorrenciaRow`, `mapParcelamentoRow`, `mapCheckinRow`, `mapLimiteRow`), pois PostgREST pode retornar `numeric` como string.

## Tabelas, Relacionamentos, Migrations, RLS e RPCs
- **Migrations / Schema DDL / Policies RLS / Código SQL da RPC**: **[NÃO ENCONTRADO NO REPO]** (o `README.md` afirma explicitamente que o schema e o RLS são mantidos externamente no projeto Supabase; não há pasta `supabase/`, arquivos `.sql` nem tipos gerados pelo Supabase CLI).
- **Tabelas e constraints inferidas diretamente das queries e comentários no código**:

| Tabela (`public.*`) | Colunas Acessadas no Código | Constraints / Comportamentos Esperados pelo Código |
| :--- | :--- | :--- |
| `tarefas` | `id`, `user_id`, `titulo`, `data`, `feito`, `grupo`, `serie_id`, `criado_em`, `plano_id`, `etiqueta_id`, `recorrencia_id`, `parcelamento_id`, `parcela_numero`, `valor`, `tipo`, `valor_pago`, `feito_em` | `user_id` tem default `auth.uid()` (omitido em `create-form.tsx`); unique constraints esperadas em `(recorrencia_id, data)` (erro `23505` tratado em `updateTask`/`postponeTask`/`generateRecorrencias`) e `(parcelamento_id, parcela_numero)`; FKs `plano_id`, `etiqueta_id`, `recorrencia_id`, `parcelamento_id` com `ON DELETE SET NULL` esperadas. Nota: `grupo` é lido/mantido no type `Task`, mas nenhuma tela atual preenche `grupo`. |
| `planos` | `id`, `user_id`, `nome`, `data_inicio`, `data_fim`, `saldo_inicial` | `DELETE` esperado com `ON DELETE SET NULL` em `tarefas`, `recorrencias` e `parcelamentos` (ver risco em `checkins` na seção 7). |
| `etiquetas` | `id`, `user_id`, `nome`, `cor`, `icone` | `DELETE` esperado com `ON DELETE SET NULL` em `tarefas`, `habitos`, `recorrencias`, `parcelamentos` e `ON DELETE CASCADE` em `limites`. |
| `habitos` | `id`, `user_id`, `titulo`, `meta_semanal`, `data_inicio`, `data_fim`, `etiqueta_id`, `ativo`, `criado_em` | `meta_semanal` inteiro `1..7`. Exclusão no cliente apaga `habito_registros` antes de `habitos`. |
| `habito_registros` | `id`, `user_id`, `habito_id`, `data` | Unique constraint esperada em `(habito_id, data)` (código trata `23505` como sucesso em `toggleRegistro`). |
| `recorrencias` | `id`, `user_id`, `titulo`, `dia_do_mes`, `valor`, `tipo`, `plano_id`, `etiqueta_id`, `data_inicio`, `data_fim`, `gerado_ate`, `ativo`, `criado_em` | `dia_do_mes` inteiro `1..31`; `gerado_ate` controla horizonte já materializado em `tarefas`. |
| `parcelamentos` | `id`, `user_id`, `titulo`, `valor_parcela`, `total_parcelas`, `numero_inicial`, `data_inicial`, `dia_do_mes`, `plano_id`, `etiqueta_id`, `ativo`, `quitado_em`, `valor_quitacao`, `criado_em` | `total_parcelas` e `numero_inicial` em `1..120`; `quitado_em` e `valor_quitacao` preenchidos pela RPC `quitar_parcelamento`. |
| `checkins` | `id`, `user_id`, `plano_id`, `semana_inicio`, `saldo_informado`, `saldo_projetado`, `saldo_realizado`, `observacao`, `criado_em` | Unique constraint em `(user_id, plano_id, semana_inicio)` (usada no `upsert`). |
| `limites` | `id`, `user_id`, `etiqueta_id`, `valor_mensal`, `criado_em` | Unique constraint em `(user_id, etiqueta_id)` (usada no `upsert`); `ON DELETE CASCADE` ao excluir etiqueta. |
| `push_subscriptions` | `id`, `user_id`, `endpoint`, `p256dh`, `auth`, `user_agent` | Unique constraint em `endpoint` (usada no `upsert` em `push-settings.tsx`). |
| `lembretes_log` | `user_id`, `data` | Unique constraint em `(user_id, data)` (erro `23505` usado em `/api/lembrete` para evitar envio duplicado no mesmo dia). |

- **Função RPC Postgres chamada**:
  - `quitar_parcelamento(p_id, p_valor, p_data)` — chamada em `components/tasks-provider.tsx:3588`. Definição SQL: **[NÃO ENCONTRADO NO REPO]**. Pelo comportamento otimista esperado, a RPC marca o parcelamento como quitado (`quitado_em`, `valor_quitacao`), consolida as parcelas pendentes na primeira parcela com sufixo `" (quitação)"`, `feito = true`, `feito_em = p_data`, `valor = soma_pendentes`, `valor_pago = p_valor`, e exclui as demais parcelas pendentes.
- **RLS**: esperado ativo em todas as tabelas acessadas pelo browser (as queries de `SELECT`/`UPDATE`/`DELETE` em `tasks-provider.tsx` raramente filtram `.eq("user_id", ...)` explicitamente, dependendo totalmente de RLS no Postgres).

## Tipagens de Domínio
Centralizadas em `lib/types.ts`:
- Tipos de entidades de banco: `Task`, `Plan`, `Etiqueta`, `Habito`, `RegistroHabito`, `Recorrencia`, `Parcelamento`, `Checkin`, `Limite`.
- Enums/uniões de domínio: `TipoValor` (`"entrada" | "saida"`), `CorEtiqueta` (8 cores), `ItemKind` (`"unica" | "semanal" | "habito" | "mensal"`), `InterpretedItem` (união discriminada retornada por `/api/interpretar`).
- Tipos de input/edição do store (`TaskEdit`, `PlanInput`, `PlanEdit`, `EtiquetaInput`, `HabitoInput`, `RecorrenciaInput`, `ParcelamentoInput`, `ParcelamentoEdit`, `CheckinInput`, `StoreStatus`) ficam em `components/tasks-provider.tsx`.
- Tipos auxiliares de cálculo ficam nos respectivos módulos em `lib/` (`MoneySummary`, `PlanLedger`, `WeekGroup` em `lib/plans.ts`; `ResumoSemanaHabito` em `lib/habits.ts`; `ResumoParcelamento`, `TotalGeral` em `lib/installments.ts`; `PontoSaldo`, `ResumoSerieSaldo` em `lib/saldo-series.ts`; `LinhaGasto`, `SituacaoLimite` em `lib/gastos.ts`; `ExportStoreData`, `ExportJsonPayload` em `lib/export.ts`).

---

# 5. Integrações Externas e Variáveis de Ambiente

## Serviços de Terceiros Integrados
- **Supabase (Auth + PostgreSQL/PostgREST)**: `lib/supabase/client.ts`, `lib/supabase/server.ts`, `proxy.ts`, `app/auth/callback/route.ts`, `components/tasks-provider.tsx`, `components/login-form.tsx`, `components/set-password-form.tsx`, `components/app-header.tsx`, `components/create-form.tsx`, `components/delete-sheet.tsx`, `components/push-settings.tsx`, `app/api/lembrete/route.ts`, `app/api/lembrete/teste/route.ts`.
- **Groq API (LLM — Chat Completions OpenAI-compatible)**: `lib/gemini.ts` (endpoint `https://api.groq.com/openai/v1/chat/completions`), consumido por `app/api/interpretar/route.ts`. *Nota: apesar do nome do arquivo `lib/gemini.ts` e do `README.md`, o provedor real em produção é a **Groq**, não o Google Gemini.*
- **Web Push (VAPID via `web-push`)**: `app/api/lembrete/route.ts`, `app/api/lembrete/teste/route.ts`, `components/push-settings.tsx`, `public/sw.js`.
- **Vercel Cron**: `vercel.json` disparando `GET /api/lembrete`.
- **Pagamentos / Storage de arquivos / E-mail transacional próprio / Analytics / Sentry**: **nenhum integrado** (e-mails de Magic Link são enviados pelo próprio Supabase Auth).

## Variáveis de Ambiente

> **Atenção**: há divergência entre o código/`.env.local` (que usam `GROQ_*`) e `.env.local.example`/`README.md` (desatualizados, ainda listando `GEMINI_*`).

| Nome da Variável de Ambiente | Onde é usada | Finalidade |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | `lib/supabase/client.ts`, `lib/supabase/server.ts`, `proxy.ts`, `app/api/lembrete/route.ts` | URL do projeto Supabase (cliente e servidor). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `lib/supabase/client.ts`, `lib/supabase/server.ts`, `proxy.ts` | Chave pública `anon` do Supabase (sujeita a RLS). |
| `SUPABASE_SERVICE_ROLE_KEY` | `app/api/lembrete/route.ts` | Chave privilegiada do Supabase (somente servidor) para o cron ler dados de todos os usuários inscritos. |
| `GROQ_API_KEY` | `lib/gemini.ts` | Chave de autenticação Bearer para a API da Groq (somente servidor). Presente no `.env.local`, **ausente** em `.env.local.example`. |
| `GROQ_MODEL` | `lib/gemini.ts` | Nome do modelo Groq usado em `/api/interpretar` (fallback hardcoded: `"gpt-oss-20b"`). Presente no `.env.local`, **ausente** em `.env.local.example`. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `components/push-settings.tsx`, `app/api/lembrete/route.ts`, `app/api/lembrete/teste/route.ts` | Chave pública VAPID (base64url) para inscrição no `PushManager` e envio Web Push. |
| `VAPID_PRIVATE_KEY` | `app/api/lembrete/route.ts`, `app/api/lembrete/teste/route.ts` | Chave privada VAPID (somente servidor). |
| `VAPID_SUBJECT` | `app/api/lembrete/route.ts`, `app/api/lembrete/teste/route.ts` | Identificador VAPID (`mailto:...` ou URL HTTPS do app; somente servidor). |
| `CRON_SECRET` | `app/api/lembrete/route.ts` | Segredo Bearer validado com `timingSafeEqual` para autorizar o disparo do cron de lembrete diário. |
| `GEMINI_API_KEY` *(legado/não usado)* | Apenas `.env.local.example` e `README.md` | **Não lida em nenhum arquivo `.ts`/`.tsx`**. Resquício antes da migração para Groq. |
| `GEMINI_MODEL` *(legado/não usado)* | Apenas `.env.local.example` e `README.md` | **Não lida em nenhum arquivo `.ts`/`.tsx`**. Resquício antes da migração para Groq. |

---

# 6. Regras de Negócio e Convenções do Projeto

## Padrões de Código e UI
- **Design System Material 3 (`DESIGN.md` + `app/globals.css`)**:
  - Uso estrito de papéis de cor (`bg-surface`, `bg-surface-container-low`, `text-on-surface`, `bg-primary`, `bg-secondary-container`, `text-error`, `.tag-<cor>`). Proibido: degradês, `backdrop-filter`/blur, glow, emojis na UI, sombras em cartões (elevação `.elevation-m3` permitida apenas na `FloatingNav`, snackbar e menu popover), animações > `350ms`.
  - Tipografia via classes utilitárias `.type-*` (`type-headline-medium`, `type-body-large`, etc.) e `tabular-nums` em todos os números/valores.
  - Alvo de toque mínimo `48x48px` (`min-h-12` / `size-12`), `.state-layer` para feedback tátil/hover/foco.
  - Folhas inferiores e diálogos sempre montados via `createPortal(..., document.body)` com `z-[60]`/`z-[70]` (sub-diálogos `z-[80]`/`z-[90]`), travamento de `document.body.style.overflow = "hidden"` e fechamento via `Escape`.
  - Texto da UI em `pt-BR`, sentence case, direto, sem diminutivos e sem pontos de exclamação.
- **Arquitetura de módulos**:
  - `lib/*.ts`: funções puras de domínio sem dependência de React.
  - `app/(app)/**/page.tsx`: componentes enxutos que apenas renderizam `*View` de `components/`.
  - `components/`: nomes de arquivos em `kebab-case`, símbolos em `PascalCase` / `camelCase`, domínio escrito em português (`etiqueta`, `habito`, `recorrencia`, `parcelamento`, `checkin`, `limite`, `gastos`) misturado com termos em inglês dos módulos iniciais (`Task`, `Plan`, `HomeView`, `CreateForm`).
- **Validação e tratamento de erro**:
  - Formulários de UI usam validação manual controlada (`useState` + helpers `parseMoney`, `isValidISODate`) sem biblioteca de formulários (`react-hook-form` não é usada).
  - API `/api/interpretar` usa Zod (`lib/schemas.ts`).
  - Falhas em mutações otimistas revertem o estado local (frequentemente com `guard` contra sobrescrita de cliques subsequentes) e exibem snackbar (`useToast`).

## Regras de Negócio Sensíveis e Invariantes (Não Quebrar)
1. **Datas sempre locais (`YYYY-MM-DD`) e parse ao meio-dia**: `parseISODate(iso)` cria `new Date(iso + "T12:00:00")` (`lib/dates.ts`) para evitar deslocamento de dia por fuso/horário de verão. `today` no store começa `null` no SSR e só é preenchido no `useLayoutEffect` do navegador para evitar erros de hidratação/prerender (`cacheComponents: true`).
2. **Semana começa na segunda-feira (`WEEK_START_DAY = 1`)**: usado uniformemente em Agenda, Planos, Hábitos e Check-in (`startOfWeekISO` / `endOfWeekISO`).
3. **Sinal e arredondamento monetário**: `Task.valor` e `Task.valor_pago` são armazenados como números **não-negativos** (`valor > 0`, `valor_pago >= 0`); o sentido vem sempre de `tipo` (`"entrada"` | `"saida"`). Se `valor === null`, `tipo` deve ser `null`. Todo cálculo monetário passa por `roundMoney()` para evitar ruído de ponto flutuante. Toda exibição monetária deve usar `<Money />` ou `formatMoney(..., { discreet })` para respeitar o modo discreto.
4. **Semântica de Previsto × Realizado**:
   - Marcar item com valor preenche `feito_em = today` e (se `valor_pago` for nulo) `valor_pago = valor`.
   - Desmarcar limpa `feito_em = null` e `valor_pago = null`.
   - Editar apenas o valor previsto (`valor`) de um item já feito **não altera** `valor_pago`.
   - `economiaTotal()` considera **somente saídas feitas** onde `valor_pago < valor`.
   - `mesDoItem()` em Gastos usa `feito_em` (se feito e preenchido) ou `data` (se pendente ou `feito_em` nulo).
5. **Regras de Hábitos (`lib/habits.ts`)**: a semana atual em andamento e a semana de `data_inicio` contam na sequência se cumpridas, mas **não quebram** a sequência se ainda não cumpridas.
6. **Parcelamentos (`lib/installments.ts`, `tasks-provider.tsx`)**:
   - `numero_inicial` e `data_inicial` não podem ser editados após criação.
   - `total_parcelas` fica limitado a `[max(1, numero_inicial, maiorParcelaPaga), 120]`.
   - Editar um parcelamento altera **somente parcelas pendentes**; o valor de uma parcela pendente só é atualizado se ainda for igual ao `valor_parcela` anterior (preserva edições manuais individuais).
   - Parcelamento com `quitado_em != null` é terminal (sem fluxo de reabrir); `resumo()` busca a tarefa de quitação pelo sufixo exato `"(quitação)"` no título.
7. **Check-in semanal (`lib/checkin.ts`)**: só dispara lembrete/cartão na Home no **domingo** (semana atual) ou na **segunda-feira** (semana anterior), e apenas se ainda não existir registro para `(plano_id, semana_inicio)`.
8. **Renovação de sessão no `proxy.ts`**: não inserir código entre `createServerClient()` e `supabase.auth.getUser()` (requisito do `@supabase/ssr`).
9. **Versionamento de snapshot local**: ao adicionar/alterar campos obrigatórios no store de `tasks-provider.tsx`, **incrementar `SNAPSHOT_VERSION`** (atualmente `9`) e atualizar os type guards `is*Like` para invalidar snapshots antigos no `localStorage`.
10. **Limite de segurança em geração semanal**: máximo de `366` itens (`MAX_ITEMS_PER_ENTRY`) por rascunho semanal, validado tanto no cliente (`create-form.tsx`) quanto na API (`/api/interpretar`).

---

# 7. Estado Atual, Dívidas Técnicas e Riscos

## Momento Atual (Código e Últimos 15 Commits)
Os últimos 15 commits (todos do autor `matheuslemes1`, concentrados entre `2026-11-12` e `2026-11-20`, trabalhando diretamente na branch atual com working tree limpo) mostram uma evolução rápida e intensa de features em 9 dias:
- `c238922` / `9bb1c6e` (12/11): edição de item + valores + Planos (`/planos`, `/planos/[id]`).
- `b7f76a7` (12/11): modo discreto (`PrivacyProvider` / `<Money />`).
- `2a8fc35` (13/11): Etiquetas (`/etiquetas`, cores tonais M3, 20 ícones).
- `4c26c45` (13/11): Agenda enxuta + folha de filtros + sugestões de etiqueta/valor pela IA.
- `a01c959` (13/11): Hábitos (`/habitos`, cartão na Home, integração na IA).
- `876f674` (14/11): Contas mensais (`/contas`, `lib/recurrence.ts`, geração automática + IA).
- `77ee523` / `f94ebf5` (14/11): Web Push + `/api/lembrete` + `/api/lembrete/teste` + `vercel.json` cron.
- `7b7f639` (16/11): Dívidas e parcelamentos (`/parcelamentos`).
- `813cf29` (19/11): Previsto × Realizado + quitação antecipada via RPC + Check-in semanal (`/checkin`).
- `a0766ad` (20/11): App Badge (Badging API) + inclusão de hábitos e check-in no lembrete diário.
- `4372058` (20/11): Gráfico de saldo SVG (`SaldoChart`) + Gastos e limites mensais (`/gastos`).
- `1a319c4` (20/11): Adiar item / adiar atrasados para hoje, desfazer exclusão, busca na Agenda e exportação JSON/CSV.
- `441ecbd` (20/11): Redesign da Home ("Agora", "Próximos dias", plano em destaque, resumo recolhível).

*Obs.: mensagens de commit recentes são genéricas (`"ok"` em 10 dos últimos 15 commits), o que dificulta auditoria histórica sem inspecionar diffs.*

## Funcional vs. Incompleto / Código Morto / Docs Desatualizadas
- **Funcional**: todas as 13 rotas (`/` até `/login`), APIs `/api/interpretar`, `/api/lembrete`, `/api/lembrete/teste`, `/auth/callback`, PWA + SW, exportação JSON/CSV. Não existem comentários `TODO`, `FIXME`, `HACK` ou telas mockadas no código.
- **Código morto / dependências não usadas**:
  - `components/debts-home-card.tsx`: não importado em lugar nenhum (removido da Home no commit `441ecbd`, embora ainda documentado no item 17 do `DESIGN.md`).
  - `components/week-section.tsx`: não importado em lugar nenhum (substituído por `agenda-week.tsx`).
  - `lucide-react` em `package.json`: instalado e nunca importado.
  - Campo `Task.grupo`: mantido no tipo e nas queries de `tarefas`, mas não utilizado em nenhuma tela.
  - Ícones `VisibilityIcon`, `VisibilityOffIcon` e `M3Spinner` estão duplicados em múltiplos arquivos (`login-form.tsx`, `set-password-form.tsx`, `app-header.tsx`, `create-form.tsx`).
- **Documentação desatualizada**:
  - `README.md` e `.env.local.example` ainda instruem `GEMINI_API_KEY` / `GEMINI_MODEL`, enquanto o código exige `GROQ_API_KEY` / `GROQ_MODEL`.
  - `README.md` ainda lista apenas a tabela `public.tarefas`, descreve login só por magic link e omite as variáveis de Web Push/Cron na seção "Publicar na Vercel".
  - `DESIGN.md` tem pequenas divergências internas entre seções antigas e novas (ex.: item 7/15/17 vs. item 8 atualizado da Home).
- **Ausência total de testes automatizados e migrations versionadas**: nenhum teste unitário/integração/E2E (mesmo com `lib/` sendo 100% funções puras altamente testáveis) e nenhum SQL versionado no repositório.

## Bugs Evidentes, Acoplamentos Fortes, Gargalos e Riscos de Segurança

### Bugs Evidentes / Inconsistências de Estado
1. **`GastosView` sem tratamento de erro e com padding duplicado (`components/gastos-view.tsx`)**: não trata `status === "error"` (renderiza estado vazio "Nenhum gasto neste mês" em vez de botão de retry) e envolve o conteúdo em `mx-auto max-w-[600px] px-4`, duplicando o padding do `app/(app)/layout.tsx` (`px-4`).
2. **`removePlan` deixa `checkins` órfãos no estado local (`components/tasks-provider.tsx:690-703`)**: ao excluir um plano, o reducer limpa `plano_id` em `tasks`, `recorrencias` e `parcelamentos`, mas não remove `checkins` do plano excluído (ficam em memória até o próximo `revalidate()`, ou causam erro de FK se o banco não tiver `ON DELETE CASCADE`).
3. **Mutações multi-etapa sem transação no cliente (`tasks-provider.tsx`)**: `removeHabito`, `updateRecorrencia` (`scheduleChanged`), `removeRecorrencia` (`removeFutureTasks`), `addParcelamento`, `updateParcelamento` e `removeParcelamento` executam múltiplos `DELETE`/`UPDATE`/`UPSERT` sequenciais a partir do navegador. Em falhas intermediárias, `removeHabito`, `updateRecorrencia` e `removeRecorrencia` restauram o estado local **sem chamar `revalidate()`**, podendo dessincronizar UI e banco.
4. **Concorrência no desfazer exclusão (`lastDeletedTaskRef`)**: apenas o último item excluído é mantido em uma única `ref`; excluir dois itens rapidamente inviabiliza desfazer o primeiro.
5. **Fragilidade no acoplamento textual da quitação**: `lib/installments.ts:151` identifica a tarefa de quitação verificando `item.titulo.endsWith("(quitação)")`; se o usuário editar o título desse item, `summary.previsto` e a exibição de economia no cartão quitado quebram.

### Acoplamentos Fortes e Gargalos de Performance
6. **God-file `components/tasks-provider.tsx` (3.918 linhas)**: concentra 9 domínios, reducer, cache `localStorage`, single-flight de recorrências e 27 ações em um único arquivo/contexto. Qualquer mudança em qualquer uma das 9 listas cria um novo objeto `StateContext` e re-renderiza todos os consumidores de `useTasks()`/`useTasksState()`.
7. **Carga completa sem paginação em 7 de 9 tabelas + `localStorage` cheio**: `revalidate()` baixa **todo o histórico** de todas as 9 tabelas a cada montagem e retorno à aba (>30s), gravando tudo num único JSON no `localStorage` (sujeito ao limite de ~5MB). Além disso, apenas `tarefas` e `habito_registros` usam paginação de 1000 linhas; `planos`, `etiquetas`, `habitos`, `recorrencias`, `parcelamentos`, `checkins`, `limites` e a query de `tarefas` em `/api/lembrete` (linha 214) não paginam e truncarão silenciosamente acima de 1000 registros (limite padrão do PostgREST).
8. **Query desnecessária ao abrir `DeleteSheet` (`components/delete-sheet.tsx:69-84`)**: toda vez que o menu de um item com `serie_id` é aberto, dispara `SELECT count(*) FROM tarefas` no Supabase mesmo já tendo todas as tarefas no store e recebendo `seriesCount`.
9. **Cron `/api/lembrete` com loop N+1 sequencial e fuso fixo**: itera usuários sequencialmente disparando 4–7 queries por usuário e assume fuso `America/Campo_Grande` hardcoded para todos os usuários.
10. **Dupla validação de sessão em `/api/*`**: `proxy.ts` chama `supabase.auth.getUser()` em `/api/interpretar` e `/api/lembrete/teste`, e cada Route Handler repete `supabase.auth.getUser()`.
11. **`CreateForm` acoplado direto ao Supabase**: `create-form.tsx:537` insere tarefas direto via `createClient().from("tarefas").insert(rows)` (omitindo `user_id`), enquanto hábitos e recorrências no mesmo clique passam pelo `TasksProvider` de forma assíncrona antes do `router.push("/")`.

### Riscos de Segurança e Confiabilidade
12. **Dependência total de RLS externo não versionado**: queries client-side de `UPDATE`/`DELETE` em `tasks-provider.tsx` e `push-settings.tsx` não filtram `user_id` explicitamente (exceto no `INSERT`/`UPSERT`). Qualquer regressão em policies RLS no painel do Supabase exporia leitura/escrita entre usuários, e não há como auditar as policies neste repositório.
13. **Dados financeiros completos em texto plano no `localStorage`**: o snapshot `feito:dados:<userId>` persiste todos os saldos, dívidas e check-ins em texto plano no navegador (o modo discreto mascara apenas a renderização).
14. **Rate limit in-memory em Serverless (`/api/lembrete/teste`) e ausência de rate limit em `/api/interpretar`**: `lastCallByUser` em memória não é compartilhado entre instâncias/cold starts na Vercel; `/api/interpretar` não possui throttle próprio por usuário, expondo a cota da `GROQ_API_KEY` a abuso por conta autenticada.
15. **Parsing de IA sem `response_format: { type: "json_object" }`**: a linha foi comentada em `lib/gemini.ts:78`, dependendo de regex/recorte entre `{` e `}` em texto livre da LLM.
