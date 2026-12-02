import type {
  Checkin,
  Etiqueta,
  Habito,
  Limite,
  Parcelamento,
  Plan,
  Recorrencia,
  RegistroHabito,
  Sonho,
  SonhoEtapa,
  Task,
  TipoValor,
} from "@/lib/types";

export type StoreStatus = "loading" | "ready" | "error";

/** Campos de uma nova tarefa criada em lote (única ou série semanal). */
export type TaskInput = {
  titulo: string;
  data: string;
  feito?: boolean;
  serie_id: string | null;
  valor: number | null;
  tipo: TipoValor | null;
  plano_id: string | null;
  etiqueta_id: string | null;
};

/** Campos de uma tarefa que podem ser editados pelo usuário. */
export type TaskEdit = Partial<
  Pick<
    Task,
    "titulo" | "data" | "valor" | "tipo" | "plano_id" | "etiqueta_id" | "valor_pago"
  >
>;
/** Campos editáveis de um plano. */
export type PlanInput = Omit<Plan, "id">;
export type PlanEdit = Partial<PlanInput>;
/** Campos editáveis de uma etiqueta. */
export type EtiquetaInput = Omit<Etiqueta, "id">;
export type EtiquetaEdit = Partial<EtiquetaInput>;
/** Campos editáveis de um hábito. */
export type HabitoInput = Omit<Habito, "id" | "criado_em">;
export type HabitoEdit = Partial<HabitoInput>;
/** Campos editáveis de uma recorrência (conta mensal). */
export type RecorrenciaInput = Omit<
  Recorrencia,
  "id" | "gerado_ate" | "criado_em"
>;
export type RecorrenciaEdit = Partial<Omit<Recorrencia, "id" | "criado_em">>;
/** Dados de um novo parcelamento (as parcelas são geradas por gerarParcelas). */
export type ParcelamentoInput = Omit<Parcelamento, "id" | "criado_em">;
/** Campos editáveis de um parcelamento (numero_inicial e data_inicial não mudam depois de criado). */
export type ParcelamentoEdit = Partial<
  Pick<
    Parcelamento,
    | "titulo"
    | "valor_parcela"
    | "total_parcelas"
    | "dia_do_mes"
    | "plano_id"
    | "etiqueta_id"
    | "ativo"
  >
>;
/** Dados de um check-in semanal (upsert por plano_id e semana_inicio). */
export type CheckinInput = Omit<Checkin, "id" | "criado_em">;
/** Campos de um novo sonho. */
export type SonhoInput = {
  titulo: string;
  descricao: string | null;
  valor_estimado: number | null;
  prazo: string | null;
  etiqueta_id: string | null;
  etapas: SonhoEtapa[];
};
/** Campos editáveis de um sonho. */
export type SonhoEdit = Partial<
  Pick<
    Sonho,
    | "titulo"
    | "descricao"
    | "valor_estimado"
    | "prazo"
    | "etiqueta_id"
    | "etapas"
    | "realizado"
    | "realizado_em"
  >
>;

export type Snapshot = {
  tasks: Task[];
  plans: Plan[];
  etiquetas: Etiqueta[];
  habitos: Habito[];
  registros: RegistroHabito[];
  recorrencias: Recorrencia[];
  parcelamentos: Parcelamento[];
  checkins: Checkin[];
  limites: Limite[];
  sonhos: Sonho[];
};

export type State = {
  tasks: Task[];
  plans: Plan[];
  etiquetas: Etiqueta[];
  habitos: Habito[];
  registros: RegistroHabito[];
  recorrencias: Recorrencia[];
  parcelamentos: Parcelamento[];
  checkins: Checkin[];
  limites: Limite[];
  sonhos: Sonho[];
  status: StoreStatus;
  /** Data de hoje (fuso local). null até montar no navegador. */
  today: string | null;
};

export type Action =
  | { type: "today"; today: string }
  | {
    type: "hydrate";
    tasks: Task[];
    plans: Plan[];
    etiquetas: Etiqueta[];
    habitos: Habito[];
    registros: RegistroHabito[];
    recorrencias: Recorrencia[];
    parcelamentos: Parcelamento[];
    checkins: Checkin[];
    limites: Limite[];
    sonhos: Sonho[];
  }
  | { type: "reset" }
  | { type: "loading" }
  | { type: "failed" }
  | {
    type: "merge";
    tasks: Task[];
    plans: Plan[];
    etiquetas: Etiqueta[];
    habitos: Habito[];
    registros: RegistroHabito[];
    recorrencias: Recorrencia[];
    parcelamentos: Parcelamento[];
    checkins: Checkin[];
    limites: Limite[];
    sonhos: Sonho[];
    locked: ReadonlySet<string>;
  }
  | { type: "update"; id: string; changes: Partial<Task>; guard?: Partial<Task> }
  | { type: "updateManyDates"; datesById: ReadonlyMap<string, string> }
  | { type: "remove"; ids: ReadonlySet<string> }
  | { type: "add"; tasks: Task[] }
  | { type: "addPlan"; plan: Plan }
  | { type: "updatePlan"; id: string; changes: Partial<Plan>; guard?: Partial<Plan> }
  | { type: "removePlan"; id: string }
  | {
    type: "restorePlan";
    plan: Plan;
    taskIds: ReadonlySet<string>;
    recorrenciaIds: ReadonlySet<string>;
    parcelamentoIds: ReadonlySet<string>;
    restoredCheckins: Checkin[];
  }
  | { type: "addEtiqueta"; etiqueta: Etiqueta }
  | { type: "updateEtiqueta"; id: string; changes: Partial<Etiqueta>; guard?: Partial<Etiqueta> }
  | { type: "removeEtiqueta"; id: string }
  | {
    type: "restoreEtiqueta";
    etiqueta: Etiqueta;
    taskIds: ReadonlySet<string>;
    habitoIds: ReadonlySet<string>;
    recorrenciaIds: ReadonlySet<string>;
    parcelamentoIds: ReadonlySet<string>;
    sonhoIds: ReadonlySet<string>;
    restoredLimites: Limite[];
  }
  | { type: "addHabito"; habito: Habito }
  | { type: "updateHabito"; id: string; changes: Partial<Habito>; guard?: Partial<Habito> }
  | { type: "removeHabito"; id: string }
  | { type: "restoreHabito"; habito: Habito; registros: RegistroHabito[] }
  | { type: "addRegistro"; registro: RegistroHabito }
  | { type: "removeRegistrosDia"; habitoId: string; dataISO: string }
  | { type: "restoreRegistros"; registros: RegistroHabito[] }
  | { type: "addRecorrencia"; recorrencia: Recorrencia }
  | {
    type: "updateRecorrencia";
    id: string;
    changes: Partial<Recorrencia>;
    guard?: Partial<Recorrencia>;
    taskChanges?: TaskEdit;
    removeFuturePendingFrom?: string;
  }
  | {
    type: "removeRecorrencia";
    id: string;
    removeFutureFrom?: string;
  }
  | {
    type: "restoreRecorrencia";
    recorrencia: Recorrencia;
    restoredTasks: Task[];
    linkedTaskIds: ReadonlySet<string>;
  }
  | { type: "addParcelamento"; parcelamento: Parcelamento; tasks: Task[] }
  | {
    type: "updateParcelamento";
    id: string;
    changes: Partial<Parcelamento>;
    guard?: Partial<Parcelamento>;
  }
  | {
    type: "removeParcelamento";
    id: string;
    /** Parcelas removidas junto (as demais ficam soltas, sem parcelamento_id). */
    removedTaskIds: ReadonlySet<string>;
  }
  | {
    type: "restoreParcelamento";
    parcelamento: Parcelamento;
    removedTasks: Task[];
    linkedTaskIds: ReadonlySet<string>;
  }
  | { type: "saveCheckin"; checkin: Checkin }
  | { type: "removeCheckin"; id: string }
  | { type: "setLimite"; limite: Limite }
  | { type: "removeLimite"; etiquetaId: string; id?: string }
  | { type: "addSonho"; sonho: Sonho }
  | { type: "updateSonho"; id: string; changes: Partial<Sonho>; guard?: Partial<Sonho> }
  | { type: "removeSonho"; id: string }
  | { type: "restoreSonho"; sonho: Sonho };

export type StateValue = {
  tasks: Task[];
  plans: Plan[];
  etiquetas: Etiqueta[];
  habitos: Habito[];
  registros: RegistroHabito[];
  recorrencias: Recorrencia[];
  parcelamentos: Parcelamento[];
  checkins: Checkin[];
  limites: Limite[];
  sonhos: Sonho[];
  status: StoreStatus;
  /** Data de hoje (fuso local). null até montar no navegador. */
  today: string | null;
  /** Item cuja folha de edição foi aberta pelo aviso "Corrigir" (foco em "Valor pago"). */
  correctingTaskId: string | null;
};

export type ActionsValue = {
  toggle: (task: Task) => void;
  /** Fecha a folha aberta por "Corrigir". */
  endCorrection: () => void;
  quitarParcelamento: (id: string, valorPago: number, dataISO: string) => void;
  remove: (task: Task) => void;
  removeSeries: (task: Task) => void;
  addMany: (tasks: Task[]) => void;
  createTasks: (inputs: TaskInput[]) => Promise<Task[] | null>;
  updateTask: (id: string, changes: TaskEdit) => void;
  postponeTask: (id: string, newDateISO: string) => void;
  postponeTasksToToday: (tasksToMove: Task[]) => void;
  addPlan: (input: PlanInput) => void;
  updatePlan: (id: string, changes: PlanEdit) => void;
  removePlan: (id: string) => void;
  addEtiqueta: (input: EtiquetaInput) => void;
  updateEtiqueta: (id: string, changes: EtiquetaEdit) => void;
  removeEtiqueta: (id: string) => void;
  addHabito: (input: HabitoInput) => void;
  updateHabito: (id: string, changes: HabitoEdit) => void;
  removeHabito: (id: string) => void;
  toggleRegistro: (habitoId: string, dataISO: string) => void;
  addRecorrencia: (input: RecorrenciaInput) => void;
  updateRecorrencia: (id: string, changes: RecorrenciaEdit) => void;
  removeRecorrencia: (
    id: string,
    options?: { removeFutureTasks?: boolean },
  ) => void;
  toggleRecorrencia: (id: string) => void;
  addParcelamento: (input: ParcelamentoInput) => void;
  updateParcelamento: (id: string, changes: ParcelamentoEdit) => void;
  removeParcelamento: (
    id: string,
    options?: { removePending?: boolean },
  ) => void;
  saveCheckin: (input: CheckinInput) => void;
  removeCheckin: (id: string) => void;
  setLimite: (etiquetaId: string, valor: number) => void;
  removeLimite: (etiquetaId: string) => void;
  addSonho: (input: SonhoInput) => void;
  updateSonho: (id: string, changes: SonhoEdit) => void;
  removeSonho: (id: string) => void;
  toggleSonhoRealizado: (sonho: Sonho) => void;
  toggleSonhoEtapa: (sonho: Sonho, etapaId: string) => void;
  addSonhoEtapa: (sonho: Sonho, titulo: string) => void;
  removeSonhoEtapa: (sonho: Sonho, etapaId: string) => void;
  refetch: () => Promise<boolean>;
};
