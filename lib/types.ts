/** Linha da tabela public.tarefas. */
export type Task = {
  id: string;
  titulo: string;
  data: string;
  feito: boolean;
  grupo: string | null;
  serie_id: string | null;
  criado_em: string;
};

export type ItemKind = "unica" | "semanal";

/** Item já validado e normalizado, devolvido por /api/interpretar. */
export type InterpretedItem =
  | { titulo: string; tipo: "unica"; data: string }
  | {
      titulo: string;
      tipo: "semanal";
      dias_da_semana: number[];
      data_inicio: string;
      data_fim: string;
    };

