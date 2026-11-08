/** Esqueleto de carregamento M3 com blocos em surface-container-highest na mesma geometria dos itens (sem brilho animado). */
export function TaskListSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Carregando">
      <div className="pb-2">
        <div className="mb-2 h-7 w-40 rounded-xs bg-surface-container-highest" />
        <div className="mb-3 h-4 w-28 rounded-xs bg-surface-container-highest" />
        <div className="flex items-center gap-3">
          <div className="h-1 flex-1 rounded-full bg-surface-container-highest" />
          <div className="h-4 w-12 rounded-xs bg-surface-container-highest" />
        </div>
      </div>

      {[3, 2].map((rows, group) => (
        <div
          key={group}
          className="rounded-lg bg-surface-container-low py-2"
        >
          <div className="flex items-center justify-between px-4 py-2">
            <span className="h-5 w-28 rounded-xs bg-surface-container-highest" />
            <span className="h-4 w-12 rounded-xs bg-surface-container-highest" />
          </div>
          <div>
            {Array.from({ length: rows }).map((_, row) => (
              <div
                key={row}
                className="relative flex min-h-14 items-center px-4 py-2 after:absolute after:bottom-0 after:left-4 after:right-0 after:h-px after:bg-outline-variant last:after:hidden"
              >
                <div className="-ml-3 flex size-12 shrink-0 items-center justify-center">
                  <div className="size-6 rounded-full bg-surface-container-highest" />
                </div>
                <div className="ml-1 h-4 w-48 rounded-xs bg-surface-container-highest" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
