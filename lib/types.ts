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

export type ItemKind = "unica" | "semanal";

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
    };
