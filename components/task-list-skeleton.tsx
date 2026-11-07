export function TaskListSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Carregando">
      <div className="space-y-2">
        <div className="h-9 w-32 rounded-lg bg-subtle" />
        <div className="h-4 w-48 rounded bg-subtle" />
      </div>
      {[3, 2].map((rows, group) => (
        <div key={group} className="space-y-2">
          <div className="h-5 w-28 rounded bg-subtle" />
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {Array.from({ length: rows }).map((_, row) => (
              <div
                key={row}
                className="flex h-[52px] items-center gap-3 border-b border-line px-[10px] last:border-b-0"
              >
                <div className="size-6 rounded-full bg-subtle" />
                <div className="h-4 flex-1 rounded bg-subtle" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

