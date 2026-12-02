export type TipoValor = "entrada" | "saida";

export type CorEtiqueta =
  | "verde"
  | "azul"
  | "ciano"
  | "amarelo"
  | "laranja"
  | "vermelho"
  | "rosa"
  | "roxo";

/** Linha da tabela public.etiquetas. */
export type Etiqueta = {
  id: string;
  nome: string;
  cor: CorEtiqueta;
  icone: string;
};

/** Linha da tabela public.tarefas. */
export type Task = {
  id: string;
  titulo: string;
  data: string;
  feito: boolean;
  grupo: string | null;
  serie_id: string | null;
  criado_em: string;
  plano_id: string | null;
  etiqueta_id: string | null;
  recorrencia_id?: string | null;
  parcelamento_id?: string | null;
  parcela_numero?: number | null;
  /** Quanto foi realmente pago/recebido (pode diferir do previsto em `valor`). */
  valor_pago?: number | null;
  /** Data local (YYYY-MM-DD) em que o item foi marcado como feito. */
  feito_em?: string | null;
  /** Sempre positivo; o sentido vem de `tipo`. null quando o item não tem valor. */
  valor: number | null;
  tipo: TipoValor | null;
};

/** Linha da tabela public.planos. */
export type Plan = {
  id: string;
  nome: string;
  data_inicio: string | null;
  data_fim: string | null;
  saldo_inicial: number;
};

/** Linha da tabela public.habitos. */
export type Habito = {
  id: string;
  titulo: string;
  meta_semanal: number;
  data_inicio: string;
  data_fim: string | null;
  etiqueta_id: string | null;
  ativo: boolean;
  criado_em?: string;
};

/** Linha da tabela public.habito_registros. */
export type RegistroHabito = {
  id: string;
  habito_id: string;
  data: string;
};

/** Linha da tabela public.recorrencias. */
export type Recorrencia = {
  id: string;
  titulo: string;
  dia_do_mes: number;
  valor: number | null;
  tipo: TipoValor | null;
  plano_id: string | null;
  etiqueta_id: string | null;
  data_inicio: string;
  data_fim: string | null;
  gerado_ate: string | null;
  ativo: boolean;
  criado_em?: string;
};

export type ItemKind = "unica" | "semanal" | "habito" | "mensal";

/** Linha da tabela public.parcelamentos. */
export type Parcelamento = {
  id: string;
  titulo: string;
  valor_parcela: number;
  total_parcelas: number;
  numero_inicial: number;
  data_inicial: string;
  dia_do_mes: number;
  plano_id: string | null;
  etiqueta_id: string | null;
  ativo: boolean;
  /** Data local em que o parcelamento foi quitado de uma vez (null enquanto em aberto). */
  quitado_em?: string | null;
  /** Total pago na quitação antecipada. */
  valor_quitacao?: number | null;
  criado_em?: string;
};

/** Linha da tabela public.checkins. */
export type Checkin = {
  id: string;
  plano_id: string;
  semana_inicio: string;
  saldo_informado: number;
  saldo_projetado: number;
  saldo_realizado: number;
  observacao: string | null;
  criado_em?: string;
};

/** Linha da tabela public.limites. */
export type Limite = {
  id: string;
  etiqueta_id: string;
  valor_mensal: number;
  criado_em?: string;
};

/** Etapa checável opcional dentro de um sonho (armazenada em jsonb). */
export type SonhoEtapa = {
  id: string;
  titulo: string;
  feito: boolean;
};

/** Linha da tabela public.sonhos. */
export type Sonho = {
  id: string;
  titulo: string;
  descricao: string | null;
  valor_estimado: number | null;
  prazo: string | null;
  etiqueta_id: string | null;
  etapas: SonhoEtapa[];
  realizado: boolean;
  realizado_em: string | null;
  criado_em: string;
};

/** Item já validado e normalizado, devolvido por /api/interpretar. */
export type InterpretedItem =
  | {
      titulo: string;
      tipo: "unica";
      data: string;
      etiqueta?: string | null;
      valor?: number | null;
      fluxo?: TipoValor | null;
    }
  | {
      titulo: string;
      tipo: "semanal";
      dias_da_semana: number[];
      data_inicio: string;
      data_fim: string;
      etiqueta?: string | null;
      valor?: number | null;
      fluxo?: TipoValor | null;
    }
  | {
      titulo: string;
      tipo: "habito";
      meta_semanal: number;
      data_fim?: string | null;
      etiqueta?: string | null;
    }
  | {
      titulo: string;
      tipo: "mensal";
      dia_do_mes: number;
      data_fim?: string | null;
      etiqueta?: string | null;
      valor?: number | null;
      fluxo?: TipoValor | null;
    };
