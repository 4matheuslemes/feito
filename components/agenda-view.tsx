"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AgendaFilterSheet,
  type FilterKind,
} from "@/components/agenda-filter-sheet";
import { AgendaWeek, type DayGroup } from "@/components/agenda-week";
import {
  CloseIcon,
  ExpandMoreIcon,
  SearchIcon,
  TaskAltIcon,
  TodayIcon,
  TuneIcon,
  UnfoldLessIcon,
  UnfoldMoreIcon,
} from "@/components/icons";
import { TagIcon } from "@/components/tag-icons";
import { TaskListSkeleton } from "@/components/task-list-skeleton";
import { TextField } from "@/components/text-field";
import { useTasks } from "@/components/use-tasks";
import {
  addDaysISO,
  endOfWeekISO,
  startOfWeekISO,
} from "@/lib/dates";
import type { Task } from "@/lib/types";

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

function formatMonthHeading(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  const monthIndex = Number(month) - 1;
  return `${MONTH_NAMES[monthIndex] ?? month} de ${year}`;
}

/** Normaliza texto para busca sem diferenciar maiúsculas nem acentos (NFD). */
function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

type WeekEntry = {
  weekStart: string;
  weekEnd: string;
  days: DayGroup[];
  allTasks: Task[];
};

type MonthEntry = {
  monthKey: string;
  weeks: WeekEntry[];
};

export function AgendaView() {
  const { tasks, etiquetas, status, today, toggle, remove, refetch } =
    useTasks();

  const [statusFilter, setStatusFilter] = useState<FilterKind>("todos");
  const [etiquetaFilter, setEtiquetaFilter] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0);

  const [monthOverrides, setMonthOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [weekOverrides, setWeekOverrides] = useState<Record<string, boolean>>(
    {},
  );
  // Overrides temporários usados apenas enquanto uma busca está ativa
  const [searchMonthOverrides, setSearchMonthOverrides] = useState<
    Record<string, boolean>
  >({});
  const [searchWeekOverrides, setSearchWeekOverrides] = useState<
    Record<string, boolean>
  >({});

  const savedOverridesRef = useRef<{
    months: Record<string, boolean>;
    weeks: Record<string, boolean>;
  } | null>(null);

  const didInitialScroll = useRef(false);

  const normalizedQuery = useMemo(
    () => normalizeSearchText(searchQuery.trim()),
    [searchQuery],
  );
  const isSearchActive = normalizedQuery.length > 0;

  const handleOpenSearch = useCallback(() => {
    if (!searchOpen) {
      savedOverridesRef.current = {
        months: { ...monthOverrides },
        weeks: { ...weekOverrides },
      };
      setSearchMonthOverrides({});
      setSearchWeekOverrides({});
      setSearchOpen(true);
      setSearchFocusTrigger((c) => c + 1);
    } else {
      setSearchFocusTrigger((c) => c + 1);
    }
  }, [searchOpen, monthOverrides, weekOverrides]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
    setSearchMonthOverrides({});
    setSearchWeekOverrides({});
    if (savedOverridesRef.current) {
      setMonthOverrides(savedOverridesRef.current.months);
      setWeekOverrides(savedOverridesRef.current.weeks);
    }
    setSearchFocusTrigger((c) => c + 1);
  }, []);

  const handleCloseSearch = useCallback(() => {
    setSearchQuery("");
    setSearchOpen(false);
    setSearchMonthOverrides({});
    setSearchWeekOverrides({});
    if (savedOverridesRef.current) {
      setMonthOverrides(savedOverridesRef.current.months);
      setWeekOverrides(savedOverridesRef.current.weeks);
      savedOverridesRef.current = null;
    }
  }, []);

  const toggleWeek = useCallback(
    (weekStart: string) => {
      if (isSearchActive) {
        setSearchWeekOverrides((prev) => ({
          ...prev,
          [weekStart]: !(prev[weekStart] ?? true),
        }));
      } else {
        setWeekOverrides((prev) => ({
          ...prev,
          [weekStart]: !(prev[weekStart] ?? false),
        }));
      }
    },
    [isSearchActive],
  );

  const hasActiveFilters =
    statusFilter !== "todos" || etiquetaFilter !== null;

  const selectedEtiqueta = useMemo(() => {
    if (!etiquetaFilter) return null;
    return etiquetas.find((e) => e.id === etiquetaFilter) ?? null;
  }, [etiquetas, etiquetaFilter]);

  const handleClearFilters = useCallback(() => {
    setStatusFilter("todos");
    setEtiquetaFilter(null);
  }, []);

  // Agrupamento por mês -> semana (segunda a domingo) -> dia
  const { months, visibleDates, totalMatches } = useMemo(() => {
    const filteredTasks = tasks.filter((task) => {
      if (statusFilter === "pendentes" && task.feito) return false;
      if (statusFilter === "concluidos" && !task.feito) return false;
      if (etiquetaFilter !== null && task.etiqueta_id !== etiquetaFilter) {
        return false;
      }
      if (
        normalizedQuery.length > 0 &&
        !normalizeSearchText(task.titulo).includes(normalizedQuery)
      ) {
        return false;
      }
      return true;
    });

    const monthGroups = new Map<string, Map<string, Task[]>>();
    for (const task of filteredTasks) {
      const monthKey = task.data.slice(0, 7);
      let dayMap = monthGroups.get(monthKey);
      if (!dayMap) {
        dayMap = new Map<string, Task[]>();
        monthGroups.set(monthKey, dayMap);
      }
      const list = dayMap.get(task.data) ?? [];
      list.push(task);
      dayMap.set(task.data, list);
    }

    const datesList: string[] = [];
    const resultMonths: MonthEntry[] = [...monthGroups.entries()].map(
      ([monthKey, dayMap]) => {
        const weeksMap = new Map<string, WeekEntry>();

        for (const [date, items] of dayMap.entries()) {
          datesList.push(date);
          const weekStart = startOfWeekISO(date);
          let week = weeksMap.get(weekStart);
          if (!week) {
            week = {
              weekStart,
              weekEnd: endOfWeekISO(date),
              days: [],
              allTasks: [],
            };
            weeksMap.set(weekStart, week);
          }
          week.allTasks.push(...items);
          week.days.push({ date, items });
        }

        // Ordena dias de cada semana cronologicamente
        for (const week of weeksMap.values()) {
          week.days.sort((a, b) => a.date.localeCompare(b.date));
        }

        // Ordena semanas cronologicamente
        const weeks = [...weeksMap.values()].sort((a, b) =>
          a.weekStart.localeCompare(b.weekStart),
        );

        return {
          monthKey,
          weeks,
        };
      },
    );

    // Ordena meses cronologicamente
    resultMonths.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    datesList.sort();

    return {
      months: resultMonths,
      visibleDates: datesList,
      totalMatches: filteredTasks.length,
    };
  }, [tasks, statusFilter, etiquetaFilter, normalizedQuery]);

  const allVisibleWeekKeys = useMemo(() => {
    return months.flatMap((m) => m.weeks.map((w) => w.weekStart));
  }, [months]);

  const allWeeksOpen =
    allVisibleWeekKeys.length > 0 &&
    allVisibleWeekKeys.every((key) =>
      isSearchActive
        ? (searchWeekOverrides[key] ?? true) === true
        : weekOverrides[key] === true,
    );

  const toggleAll = useCallback(() => {
    if (isSearchActive) {
      const nextVal = !allWeeksOpen;
      setSearchMonthOverrides((prev) => {
        const next = { ...prev };
        for (const m of months) next[m.monthKey] = nextVal ? true : prev[m.monthKey] ?? true;
        return next;
      });
      setSearchWeekOverrides((prev) => {
        const next = { ...prev };
        for (const key of allVisibleWeekKeys) next[key] = nextVal;
        return next;
      });
      return;
    }
    if (allWeeksOpen) {
      setWeekOverrides((prev) => {
        const next = { ...prev };
        for (const key of allVisibleWeekKeys) {
          next[key] = false;
        }
        return next;
      });
    } else {
      setMonthOverrides((prev) => {
        const next = { ...prev };
        for (const m of months) {
          next[m.monthKey] = true;
        }
        return next;
      });
      setWeekOverrides((prev) => {
        const next = { ...prev };
        for (const key of allVisibleWeekKeys) {
          next[key] = true;
        }
        return next;
      });
    }
  }, [isSearchActive, allWeeksOpen, allVisibleWeekKeys, months]);

  const currentWeekStart = today ? startOfWeekISO(today) : null;
  const currentMonthKey = today ? today.slice(0, 7) : "";
  const tomorrow = today ? addDaysISO(today, 1) : undefined;

  // Rolagem inicial até a semana atual (recolhida)
  useEffect(() => {
    if (status !== "ready" || !today || didInitialScroll.current) return;
    didInitialScroll.current = true;
    if (!currentWeekStart) return;

    requestAnimationFrame(() => {
      const targetWeek =
        allVisibleWeekKeys.find((w) => w >= currentWeekStart) ??
        allVisibleWeekKeys[0];
      if (targetWeek) {
        const weekEl = document.getElementById(`agenda-week-${targetWeek}`);
        weekEl?.scrollIntoView({ behavior: "instant", block: "start" });
      }
    });
  }, [status, today, currentWeekStart, allVisibleWeekKeys]);

  // Ação ao clicar em "Ir para hoje": abre a semana e rola até o dia ou próxima semana com itens
  const handleGoToToday = useCallback(() => {
    if (!today) return;
    const targetDate =
      visibleDates.find((d) => d === today) ??
      visibleDates.find((d) => d > today) ??
      visibleDates[visibleDates.length - 1] ??
      null;

    if (!targetDate) return;

    const monthKey = targetDate.slice(0, 7);
    const weekStart = startOfWeekISO(targetDate);

    setMonthOverrides((prev) => ({ ...prev, [monthKey]: true }));
    setWeekOverrides((prev) => ({ ...prev, [weekStart]: true }));

    requestAnimationFrame(() => {
      const dayEl = document.getElementById(`agenda-day-${targetDate}`);
      if (dayEl) {
        dayEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        const weekEl = document.getElementById(`agenda-week-${weekStart}`);
        weekEl?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }, [today, visibleDates]);

  if (status === "loading" || !today) {
    return <TaskListSkeleton />;
  }

  if (status === "error") {
    return (
      <div className="rounded-lg bg-surface-container-low p-6 text-center">
        <p className="type-body-medium mb-4 text-on-surface-variant">
          Não foi possível carregar a agenda. Verifique a conexão e tente de
          novo.
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-on-primary"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-24">
      {/* 1) Cabeçalho da página: título e quatro botões de ícone de 48px */}
      <header className="flex items-center justify-between pb-1">
        <h1 className="type-headline-medium text-on-surface">Agenda</h1>

        {tasks.length > 0 && (
          <div className="-mr-2 flex items-center">
            {/* Botão Buscar */}
            <button
              type="button"
              aria-label="Buscar"
              aria-expanded={searchOpen}
              onClick={handleOpenSearch}
              className="state-layer relative flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <SearchIcon size={24} />
              {isSearchActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 size-2 rounded-full bg-primary"
                />
              )}
            </button>

            {/* Botão 1: Ir para hoje */}
            <button
              type="button"
              aria-label="Ir para hoje"
              onClick={handleGoToToday}
              className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <TodayIcon size={24} />
            </button>

            {/* Botão 2: Expandir tudo / Recolher tudo */}
            {allVisibleWeekKeys.length > 0 && (
              <button
                type="button"
                aria-label={allWeeksOpen ? "Recolher tudo" : "Expandir tudo"}
                onClick={toggleAll}
                className="state-layer flex size-12 items-center justify-center rounded-full text-on-surface-variant"
              >
                {allWeeksOpen ? (
                  <UnfoldLessIcon size={24} />
                ) : (
                  <UnfoldMoreIcon size={24} />
                )}
              </button>
            )}

            {/* Botão 3: Filtros */}
            <button
              type="button"
              aria-label="Filtros"
              aria-haspopup="dialog"
              onClick={() => setFilterSheetOpen(true)}
              className="state-layer relative flex size-12 items-center justify-center rounded-full text-on-surface-variant"
            >
              <TuneIcon size={24} />
              {hasActiveFilters && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 size-2 rounded-full bg-primary"
                />
              )}
            </button>
          </div>
        )}
      </header>

      {/* Barra de busca sob demanda */}
      {searchOpen && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <TextField
              key={searchFocusTrigger}
              label="Buscar itens"
              value={searchQuery}
              autoFocus
              onChange={(event) => {
                const val = event.target.value;
                setSearchQuery(val);
                if (val.trim().length === 0) {
                  setSearchMonthOverrides({});
                  setSearchWeekOverrides({});
                  if (savedOverridesRef.current) {
                    setMonthOverrides(savedOverridesRef.current.months);
                    setWeekOverrides(savedOverridesRef.current.weeks);
                  }
                }
              }}
              leadingIcon={<SearchIcon size={24} />}
              containerClass="bg-surface"
              className="min-w-0 flex-1"
              trailingSlot={
                searchQuery.length > 0 ? (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={handleClearSearch}
                    className="state-layer type-label-medium flex h-10 items-center justify-center rounded-full px-3 text-primary"
                  >
                    Limpar
                  </button>
                ) : undefined
              }
            />
            <button
              type="button"
              aria-label="Fechar busca"
              onClick={handleCloseSearch}
              className="state-layer mt-1 flex size-12 shrink-0 items-center justify-center rounded-full text-on-surface-variant"
            >
              <CloseIcon size={24} />
            </button>
          </div>

          {isSearchActive && (
            <p className="type-body-small px-1 text-on-surface-variant tabular-nums">
              {totalMatches === 0
                ? "Nenhum resultado"
                : totalMatches === 1
                  ? "1 resultado"
                  : `${totalMatches} resultados`}
            </p>
          )}
        </div>
      )}

      {/* 2) Filtros ativos: linha com chips pequenos removíveis */}
      {hasActiveFilters && (
        <div
          role="region"
          aria-label="Filtros ativos"
          className="flex flex-wrap items-center gap-2 pt-1 pb-2"
        >
          {statusFilter !== "todos" && (
            <button
              type="button"
              onClick={() => setStatusFilter("todos")}
              aria-label={`Remover filtro de status ${
                statusFilter === "pendentes" ? "Pendentes" : "Concluídos"
              }`}
              className="state-layer type-label-medium inline-flex h-8 items-center gap-1.5 rounded-lg bg-secondary-container px-3 text-on-secondary-container transition-colors"
            >
              <span>
                {statusFilter === "pendentes" ? "Pendentes" : "Concluídos"}
              </span>
              <CloseIcon size={16} className="shrink-0" />
            </button>
          )}

          {selectedEtiqueta && (
            <button
              type="button"
              onClick={() => setEtiquetaFilter(null)}
              aria-label={`Remover filtro da etiqueta ${selectedEtiqueta.nome}`}
              className="state-layer type-label-medium inline-flex h-8 items-center gap-1.5 rounded-lg bg-secondary-container px-3 text-on-secondary-container transition-colors"
            >
              <TagIcon
                name={selectedEtiqueta.icone}
                size={16}
                className="shrink-0"
              />
              <span>{selectedEtiqueta.nome}</span>
              <CloseIcon size={16} className="shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* Estado vazio geral (sem compromissos cadastrados) */}
      {tasks.length === 0 && (
        <section className="flex flex-col items-center rounded-lg bg-surface-container-low px-6 py-8 text-center">
          <TaskAltIcon size={48} className="text-outline" />
          <h2 className="type-title-medium mt-3 text-on-surface">
            Agenda livre
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            Nenhum compromisso cadastrado ainda.
          </p>
          <div className="mt-4">
            <Link
              href="/criar"
              className="state-layer type-label-large inline-flex min-h-12 items-center justify-center rounded-full bg-secondary-container px-6 text-on-secondary-container"
            >
              Criar itens
            </Link>
          </div>
        </section>
      )}

      {/* Estado vazio para o filtro ou busca selecionada */}
      {tasks.length > 0 && months.length === 0 && (
        <section className="rounded-lg bg-surface-container-low p-6 text-center">
          <p className="type-body-medium text-on-surface-variant">
            {isSearchActive
              ? "Nenhum resultado"
              : "Nenhum compromisso encontrado para os filtros selecionados."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="state-layer type-label-medium mt-3 inline-flex h-8 items-center justify-center rounded-lg border border-outline px-4 text-on-surface hover:bg-surface-container"
            >
              Limpar filtros
            </button>
          )}
        </section>
      )}

      {/* 4) Seções por mês: apenas título com chevron, tocável */}
      <div className="space-y-4">
        {months.map(({ monthKey, weeks }) => {
          const isMonthExpanded = isSearchActive
            ? (searchMonthOverrides[monthKey] ?? true)
            : (monthOverrides[monthKey] ??
              (currentMonthKey ? monthKey >= currentMonthKey : true));
          const monthTitle = formatMonthHeading(monthKey);
          const contentId = `month-content-${monthKey}`;

          return (
            <section key={monthKey} className="space-y-3">
              <button
                type="button"
                aria-expanded={isMonthExpanded}
                aria-controls={contentId}
                onClick={() => {
                  if (isSearchActive) {
                    setSearchMonthOverrides((prev) => ({
                      ...prev,
                      [monthKey]: !isMonthExpanded,
                    }));
                  } else {
                    setMonthOverrides((prev) => ({
                      ...prev,
                      [monthKey]: !isMonthExpanded,
                    }));
                  }
                }}
                className="state-layer flex min-h-12 w-full items-center justify-between py-1 text-left"
              >
                <h2 className="type-title-medium text-on-surface">
                  {monthTitle}
                </h2>
                <ExpandMoreIcon
                  size={24}
                  className={`shrink-0 text-on-surface-variant transition-transform duration-200 motion-reduce:transition-none ${
                    isMonthExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isMonthExpanded && (
                <div id={contentId} className="space-y-3">
                  {weeks.map((week) => (
                    <AgendaWeek
                      key={week.weekStart}
                      id={`agenda-week-${week.weekStart}`}
                      weekStart={week.weekStart}
                      weekEnd={week.weekEnd}
                      days={week.days}
                      allTasks={week.allTasks}
                      expanded={
                        isSearchActive
                          ? (searchWeekOverrides[week.weekStart] ?? true)
                          : (weekOverrides[week.weekStart] ?? false)
                      }
                      onToggle={toggleWeek}
                      onTaskToggle={toggle}
                      onTaskDelete={remove}
                      today={today}
                      tomorrow={tomorrow}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* 3) Folha de filtros modal */}
      <AgendaFilterSheet
        isOpen={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        etiquetaFilter={etiquetaFilter}
        onEtiquetaFilterChange={setEtiquetaFilter}
        onClearFilters={handleClearFilters}
      />
    </div>
  );
}
