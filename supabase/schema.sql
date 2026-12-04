-- ============================================================================
-- Schema de referência do Supabase (schema `public`) — Projeto Feito
-- Extraído da estrutura ativa em produção (16 tabelas ativas; tabelas
-- `*_bkp_*` e `*_backup_*` foram intencionalmente ignoradas).
--
-- Schema, constraints, índices, RLS e RPC refletem fielmente a produção.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabelas (em ordem de dependência)
-- ----------------------------------------------------------------------------

CREATE TABLE public.planos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  nome text NOT NULL,
  data_inicio date,
  data_fim date,
  saldo_inicial numeric NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT planos_pkey PRIMARY KEY (id),
  CONSTRAINT planos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE public.etiquetas (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  nome text NOT NULL,
  cor text NOT NULL,
  icone text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT etiquetas_pkey PRIMARY KEY (id),
  CONSTRAINT etiquetas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT etiquetas_user_id_nome_key UNIQUE (user_id, nome),
  CONSTRAINT etiquetas_cor_check CHECK (cor = ANY (ARRAY['verde'::text, 'azul'::text, 'ciano'::text, 'amarelo'::text, 'laranja'::text, 'vermelho'::text, 'rosa'::text, 'roxo'::text]))
);

CREATE TABLE public.habitos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  meta_semanal smallint NOT NULL,
  data_inicio date NOT NULL DEFAULT CURRENT_DATE,
  data_fim date,
  etiqueta_id uuid,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT habitos_pkey PRIMARY KEY (id),
  CONSTRAINT habitos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT habitos_etiqueta_id_fkey FOREIGN KEY (etiqueta_id) REFERENCES public.etiquetas(id) ON DELETE SET NULL,
  CONSTRAINT habitos_meta_semanal_check CHECK (meta_semanal >= 1 AND meta_semanal <= 7)
);

CREATE TABLE public.habito_registros (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  habito_id uuid NOT NULL,
  data date NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT habito_registros_pkey PRIMARY KEY (id),
  CONSTRAINT habito_registros_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT habito_registros_habito_id_fkey FOREIGN KEY (habito_id) REFERENCES public.habitos(id) ON DELETE CASCADE,
  CONSTRAINT habito_registros_habito_id_data_key UNIQUE (habito_id, data)
);

CREATE TABLE public.recorrencias (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  dia_do_mes smallint NOT NULL,
  valor numeric,
  tipo text,
  plano_id uuid,
  etiqueta_id uuid,
  data_inicio date NOT NULL DEFAULT CURRENT_DATE,
  data_fim date,
  gerado_ate date,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recorrencias_pkey PRIMARY KEY (id),
  CONSTRAINT recorrencias_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT recorrencias_plano_id_fkey FOREIGN KEY (plano_id) REFERENCES public.planos(id) ON DELETE SET NULL,
  CONSTRAINT recorrencias_etiqueta_id_fkey FOREIGN KEY (etiqueta_id) REFERENCES public.etiquetas(id) ON DELETE SET NULL,
  CONSTRAINT recorrencias_dia_do_mes_check CHECK (dia_do_mes >= 1 AND dia_do_mes <= 31),
  CONSTRAINT recorrencias_tipo_check CHECK (tipo = ANY (ARRAY['entrada'::text, 'saida'::text])),
  CONSTRAINT recorrencias_valor_tipo_check CHECK ((valor IS NULL AND tipo IS NULL) OR (valor IS NOT NULL AND tipo IS NOT NULL AND valor >= (0)::numeric))
);

CREATE TABLE public.parcelamentos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  valor_parcela numeric NOT NULL,
  total_parcelas smallint NOT NULL,
  numero_inicial smallint NOT NULL DEFAULT 1,
  data_inicial date NOT NULL,
  dia_do_mes smallint NOT NULL,
  plano_id uuid,
  etiqueta_id uuid,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  quitado_em date,
  valor_quitacao numeric,
  CONSTRAINT parcelamentos_pkey PRIMARY KEY (id),
  CONSTRAINT parcelamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT parcelamentos_plano_id_fkey FOREIGN KEY (plano_id) REFERENCES public.planos(id) ON DELETE SET NULL,
  CONSTRAINT parcelamentos_etiqueta_id_fkey FOREIGN KEY (etiqueta_id) REFERENCES public.etiquetas(id) ON DELETE SET NULL,
  CONSTRAINT parcelamentos_valor_parcela_check CHECK (valor_parcela > (0)::numeric),
  CONSTRAINT parcelamentos_valor_quitacao_check CHECK (valor_quitacao IS NULL OR valor_quitacao >= (0)::numeric),
  CONSTRAINT parcelamentos_numero_inicial_check CHECK (numero_inicial >= 1),
  CONSTRAINT parcelamentos_total_parcelas_check CHECK (total_parcelas >= 1 AND total_parcelas <= 120),
  CONSTRAINT parcelamentos_numero_inicial_total_check CHECK (numero_inicial <= total_parcelas),
  CONSTRAINT parcelamentos_dia_do_mes_check CHECK (dia_do_mes >= 1 AND dia_do_mes <= 31)
);

CREATE TABLE public.tarefas (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  data date NOT NULL,
  feito boolean NOT NULL DEFAULT false,
  grupo text,
  serie_id uuid,
  criado_em timestamptz NOT NULL DEFAULT now(),
  plano_id uuid,
  valor numeric,
  tipo text,
  etiqueta_id uuid,
  recorrencia_id uuid,
  parcelamento_id uuid,
  parcela_numero smallint,
  valor_pago numeric,
  feito_em date,
  CONSTRAINT tarefas_pkey PRIMARY KEY (id),
  CONSTRAINT tarefas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT tarefas_plano_id_fkey FOREIGN KEY (plano_id) REFERENCES public.planos(id) ON DELETE SET NULL,
  CONSTRAINT tarefas_etiqueta_id_fkey FOREIGN KEY (etiqueta_id) REFERENCES public.etiquetas(id) ON DELETE SET NULL,
  CONSTRAINT tarefas_recorrencia_id_fkey FOREIGN KEY (recorrencia_id) REFERENCES public.recorrencias(id) ON DELETE SET NULL,
  CONSTRAINT tarefas_parcelamento_id_fkey FOREIGN KEY (parcelamento_id) REFERENCES public.parcelamentos(id) ON DELETE SET NULL,
  CONSTRAINT tarefas_tipo_check CHECK (tipo = ANY (ARRAY['entrada'::text, 'saida'::text])),
  CONSTRAINT tarefas_valor_pago_check CHECK (valor_pago IS NULL OR valor_pago >= (0)::numeric),
  CONSTRAINT tarefas_valor_tipo_check CHECK ((valor IS NULL AND tipo IS NULL) OR (valor IS NOT NULL AND tipo IS NOT NULL AND valor >= (0)::numeric))
);

CREATE TABLE public.checkins (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  plano_id uuid NOT NULL,
  semana_inicio date NOT NULL,
  saldo_informado numeric NOT NULL,
  saldo_projetado numeric NOT NULL,
  saldo_realizado numeric,
  observacao text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT checkins_pkey PRIMARY KEY (id),
  CONSTRAINT checkins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT checkins_plano_id_fkey FOREIGN KEY (plano_id) REFERENCES public.planos(id) ON DELETE CASCADE,
  CONSTRAINT checkins_user_id_plano_id_semana_inicio_key UNIQUE (user_id, plano_id, semana_inicio)
);

CREATE TABLE public.limites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  etiqueta_id uuid NOT NULL,
  valor_mensal numeric NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT limites_pkey PRIMARY KEY (id),
  CONSTRAINT limites_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT limites_etiqueta_id_fkey FOREIGN KEY (etiqueta_id) REFERENCES public.etiquetas(id) ON DELETE CASCADE,
  CONSTRAINT limites_user_id_etiqueta_id_key UNIQUE (user_id, etiqueta_id),
  CONSTRAINT limites_valor_mensal_check CHECK (valor_mensal > (0)::numeric)
);

CREATE TABLE public.sonhos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  descricao text,
  valor_estimado numeric,
  prazo date,
  etiqueta_id uuid,
  etapas jsonb NOT NULL DEFAULT '[]'::jsonb,
  realizado boolean NOT NULL DEFAULT false,
  realizado_em date,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sonhos_pkey PRIMARY KEY (id),
  CONSTRAINT sonhos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT sonhos_etiqueta_id_fkey FOREIGN KEY (etiqueta_id) REFERENCES public.etiquetas(id) ON DELETE SET NULL,
  CONSTRAINT sonhos_titulo_check CHECK (btrim(titulo) <> ''::text),
  CONSTRAINT sonhos_valor_estimado_check CHECK (valor_estimado IS NULL OR valor_estimado >= (0)::numeric),
  CONSTRAINT sonhos_etapas_check CHECK (jsonb_typeof(etapas) = 'array'::text),
  CONSTRAINT sonhos_realizado_em_check CHECK (realizado OR realizado_em IS NULL)
);

CREATE TABLE public.push_subscriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id),
  CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint)
);

CREATE TABLE public.lembretes_log (
  user_id uuid NOT NULL,
  data date NOT NULL,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lembretes_log_pkey PRIMARY KEY (user_id, data),
  CONSTRAINT lembretes_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 2. Índices adicionais
-- ----------------------------------------------------------------------------

CREATE INDEX habito_registros_user_data_idx ON public.habito_registros USING btree (user_id, data);
CREATE UNIQUE INDEX tarefas_parcela_uidx ON public.tarefas USING btree (parcelamento_id, parcela_numero);
CREATE UNIQUE INDEX tarefas_recorrencia_data_uidx ON public.tarefas USING btree (recorrencia_id, data);
CREATE INDEX tarefas_plano_idx ON public.tarefas USING btree (plano_id);
CREATE INDEX tarefas_user_data_idx ON public.tarefas USING btree (user_id, data);
CREATE INDEX tarefas_etiqueta_idx ON public.tarefas USING btree (etiqueta_id);
CREATE INDEX sonhos_user_realizado_idx ON public.sonhos USING btree (user_id, realizado);
CREATE INDEX sonhos_etiqueta_idx ON public.sonhos USING btree (etiqueta_id);

-- ----------------------------------------------------------------------------
-- 3. Row Level Security (RLS) e Policies
-- ----------------------------------------------------------------------------

ALTER TABLE public.planos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habitos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habito_registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recorrencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcelamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tarefas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.limites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sonhos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lembretes_log ENABLE ROW LEVEL SECURITY;

-- planos
CREATE POLICY planos_select_own ON public.planos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY planos_insert_own ON public.planos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY planos_update_own ON public.planos FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY planos_delete_own ON public.planos FOR DELETE USING (auth.uid() = user_id);

-- etiquetas
CREATE POLICY etiquetas_select_own ON public.etiquetas FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY etiquetas_insert_own ON public.etiquetas FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY etiquetas_update_own ON public.etiquetas FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY etiquetas_delete_own ON public.etiquetas FOR DELETE USING (auth.uid() = user_id);

-- habitos
CREATE POLICY habitos_select_own ON public.habitos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY habitos_insert_own ON public.habitos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY habitos_update_own ON public.habitos FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY habitos_delete_own ON public.habitos FOR DELETE USING (auth.uid() = user_id);

-- habito_registros (sem UPDATE; INSERT garante posse do hábito pai)
CREATE POLICY registros_select_own ON public.habito_registros FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY registros_delete_own ON public.habito_registros FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY registros_insert_own ON public.habito_registros FOR INSERT WITH CHECK (
  (auth.uid() = user_id)
  AND (
    EXISTS (
      SELECT 1
      FROM public.habitos h
      WHERE h.id = habito_registros.habito_id
        AND h.user_id = auth.uid()
    )
  )
);

-- recorrencias
CREATE POLICY recorrencias_select_own ON public.recorrencias FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY recorrencias_insert_own ON public.recorrencias FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY recorrencias_update_own ON public.recorrencias FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY recorrencias_delete_own ON public.recorrencias FOR DELETE USING (auth.uid() = user_id);

-- parcelamentos
CREATE POLICY parcelamentos_select_own ON public.parcelamentos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY parcelamentos_insert_own ON public.parcelamentos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY parcelamentos_update_own ON public.parcelamentos FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY parcelamentos_delete_own ON public.parcelamentos FOR DELETE USING (auth.uid() = user_id);

-- tarefas
CREATE POLICY tarefas_select_own ON public.tarefas FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY tarefas_insert_own ON public.tarefas FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY tarefas_update_own ON public.tarefas FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY tarefas_delete_own ON public.tarefas FOR DELETE USING (auth.uid() = user_id);

-- checkins
CREATE POLICY checkins_select_own ON public.checkins FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY checkins_insert_own ON public.checkins FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY checkins_update_own ON public.checkins FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY checkins_delete_own ON public.checkins FOR DELETE USING (auth.uid() = user_id);

-- limites
CREATE POLICY limites_select_own ON public.limites FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY limites_insert_own ON public.limites FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY limites_update_own ON public.limites FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY limites_delete_own ON public.limites FOR DELETE USING (auth.uid() = user_id);

-- sonhos
CREATE POLICY sonhos_select_own ON public.sonhos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY sonhos_insert_own ON public.sonhos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY sonhos_update_own ON public.sonhos FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY sonhos_delete_own ON public.sonhos FOR DELETE USING (auth.uid() = user_id);

-- push_subscriptions
CREATE POLICY push_select_own ON public.push_subscriptions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY push_insert_own ON public.push_subscriptions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY push_update_own ON public.push_subscriptions FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY push_delete_own ON public.push_subscriptions FOR DELETE USING (auth.uid() = user_id);

-- lembretes_log: RLS habilitada e nenhuma policy criada (acesso exclusivo via `service_role`).

-- ----------------------------------------------------------------------------
-- 4. Funções RPC
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.quitar_parcelamento(p_id uuid, p_valor numeric, p_data date)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_titulo text;
  v_primeira uuid;
  v_soma numeric;
begin
  if p_valor is null or p_valor < 0 or p_data is null then
    raise exception 'valor ou data invalidos';
  end if;
  select titulo into v_titulo from public.parcelamentos where id = p_id and quitado_em is null;
  if not found then
    raise exception 'parcelamento nao encontrado ou ja quitado';
  end if;
  select id into v_primeira from public.tarefas
    where parcelamento_id = p_id and feito = false order by parcela_numero asc limit 1;
  if v_primeira is null then
    raise exception 'nao ha parcelas pendentes';
  end if;
  select coalesce(sum(valor), 0) into v_soma from public.tarefas
    where parcelamento_id = p_id and feito = false;
  update public.tarefas
    set titulo = v_titulo || ' (quitação)', data = p_data, feito = true, feito_em = p_data,
        valor = v_soma, valor_pago = p_valor, tipo = 'saida'
    where id = v_primeira;
  delete from public.tarefas where parcelamento_id = p_id and feito = false and id <> v_primeira;
  update public.parcelamentos set quitado_em = p_data, valor_quitacao = p_valor where id = p_id;
end;
$function$;

-- ============================================================================
-- Módulo Financeiro independente (/financeiro)
-- ============================================================================

CREATE TABLE public.fin_config (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  saldo_inicial numeric NOT NULL DEFAULT 0,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_config_pkey PRIMARY KEY (user_id),
  CONSTRAINT fin_config_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE public.fin_contas_fixas (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  tipo text NOT NULL,
  valor numeric NOT NULL,
  categoria text,
  dia_vencimento smallint NOT NULL,
  data_inicio date NOT NULL DEFAULT CURRENT_DATE,
  data_fim date,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_contas_fixas_pkey PRIMARY KEY (id),
  CONSTRAINT fin_contas_fixas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT fin_contas_fixas_tipo_check CHECK (tipo = ANY (ARRAY['entrada'::text, 'saida'::text])),
  CONSTRAINT fin_contas_fixas_valor_check CHECK (valor >= (0)::numeric),
  CONSTRAINT fin_contas_fixas_dia_vencimento_check CHECK (dia_vencimento >= 1 AND dia_vencimento <= 31)
);

CREATE TABLE public.fin_financiamentos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  categoria text,
  valor_parcela numeric NOT NULL,
  total_parcelas smallint NOT NULL,
  numero_inicial smallint NOT NULL DEFAULT 1,
  dia_vencimento smallint NOT NULL,
  data_inicial date NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  quitado_em date,
  valor_quitacao numeric,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_financiamentos_pkey PRIMARY KEY (id),
  CONSTRAINT fin_financiamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT fin_financiamentos_valor_parcela_check CHECK (valor_parcela > (0)::numeric),
  CONSTRAINT fin_financiamentos_total_parcelas_check CHECK (total_parcelas >= 1 AND total_parcelas <= 420),
  CONSTRAINT fin_financiamentos_numero_inicial_check CHECK (numero_inicial >= 1 AND numero_inicial <= total_parcelas),
  CONSTRAINT fin_financiamentos_dia_vencimento_check CHECK (dia_vencimento >= 1 AND dia_vencimento <= 31),
  CONSTRAINT fin_financiamentos_valor_quitacao_check CHECK (valor_quitacao IS NULL OR valor_quitacao >= (0)::numeric)
);

CREATE TABLE public.fin_lancamentos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  titulo text NOT NULL,
  tipo text NOT NULL,
  valor numeric NOT NULL,
  valor_pago numeric,
  data date NOT NULL,
  pago boolean NOT NULL DEFAULT false,
  pago_em date,
  categoria text,
  observacao text,
  competencia text,
  conta_fixa_id uuid,
  financiamento_id uuid,
  parcela_numero smallint,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fin_lancamentos_pkey PRIMARY KEY (id),
  CONSTRAINT fin_lancamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT fin_lancamentos_conta_fixa_id_fkey FOREIGN KEY (conta_fixa_id) REFERENCES public.fin_contas_fixas(id) ON DELETE SET NULL,
  CONSTRAINT fin_lancamentos_financiamento_id_fkey FOREIGN KEY (financiamento_id) REFERENCES public.fin_financiamentos(id) ON DELETE SET NULL,
  CONSTRAINT fin_lancamentos_tipo_check CHECK (tipo = ANY (ARRAY['entrada'::text, 'saida'::text])),
  CONSTRAINT fin_lancamentos_valor_check CHECK (valor >= (0)::numeric),
  CONSTRAINT fin_lancamentos_valor_pago_check CHECK (valor_pago IS NULL OR valor_pago >= (0)::numeric)
);

-- Índices do módulo Financeiro
CREATE INDEX fin_contas_fixas_user_idx ON public.fin_contas_fixas USING btree (user_id);
CREATE INDEX fin_financiamentos_user_idx ON public.fin_financiamentos USING btree (user_id);
CREATE INDEX fin_lancamentos_user_data_idx ON public.fin_lancamentos USING btree (user_id, data);
CREATE INDEX fin_lancamentos_conta_fixa_idx ON public.fin_lancamentos USING btree (conta_fixa_id);
CREATE INDEX fin_lancamentos_financiamento_idx ON public.fin_lancamentos USING btree (financiamento_id);
CREATE UNIQUE INDEX fin_lancamentos_conta_fixa_data_uidx ON public.fin_lancamentos USING btree (conta_fixa_id, data) WHERE conta_fixa_id IS NOT NULL;
CREATE UNIQUE INDEX fin_lancamentos_financiamento_parcela_uidx ON public.fin_lancamentos USING btree (financiamento_id, parcela_numero) WHERE financiamento_id IS NOT NULL;

-- RLS e policies do módulo Financeiro
ALTER TABLE public.fin_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_contas_fixas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_financiamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_lancamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY fin_config_select_own ON public.fin_config FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY fin_config_insert_own ON public.fin_config FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_config_update_own ON public.fin_config FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_config_delete_own ON public.fin_config FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY fin_contas_fixas_select_own ON public.fin_contas_fixas FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY fin_contas_fixas_insert_own ON public.fin_contas_fixas FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_contas_fixas_update_own ON public.fin_contas_fixas FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_contas_fixas_delete_own ON public.fin_contas_fixas FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY fin_financiamentos_select_own ON public.fin_financiamentos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY fin_financiamentos_insert_own ON public.fin_financiamentos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_financiamentos_update_own ON public.fin_financiamentos FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_financiamentos_delete_own ON public.fin_financiamentos FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY fin_lancamentos_select_own ON public.fin_lancamentos FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY fin_lancamentos_insert_own ON public.fin_lancamentos FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_lancamentos_update_own ON public.fin_lancamentos FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY fin_lancamentos_delete_own ON public.fin_lancamentos FOR DELETE USING (auth.uid() = user_id);

-- RPC para quitar financiamento no módulo Financeiro
CREATE OR REPLACE FUNCTION public.fin_quitar_financiamento(p_id uuid, p_valor numeric, p_data date)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_titulo text;
  v_primeira uuid;
  v_soma numeric;
begin
  if p_valor is null or p_valor < 0 or p_data is null then
    raise exception 'valor ou data invalidos';
  end if;
  select titulo into v_titulo from public.fin_financiamentos where id = p_id and quitado_em is null and user_id = auth.uid();
  if not found then
    raise exception 'financiamento nao encontrado ou ja quitado';
  end if;
  select id into v_primeira from public.fin_lancamentos
    where financiamento_id = p_id and pago = false order by parcela_numero asc limit 1;
  if v_primeira is null then
    raise exception 'nao ha parcelas pendentes';
  end if;
  select coalesce(sum(valor), 0) into v_soma from public.fin_lancamentos
    where financiamento_id = p_id and pago = false;
  update public.fin_lancamentos
    set titulo = v_titulo || ' (quitação)', data = p_data, pago = true, pago_em = p_data,
        valor = v_soma, valor_pago = p_valor, tipo = 'saida'
    where id = v_primeira;
  delete from public.fin_lancamentos where financiamento_id = p_id and pago = false and id <> v_primeira;
  update public.fin_financiamentos set quitado_em = p_data, valor_quitacao = p_valor, ativo = false where id = p_id;
end;
$function$;
