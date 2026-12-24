export function PageSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Memuat halaman"
      className="space-y-6 px-4 py-6 lg:px-8 lg:py-8"
    >
      <div className="space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-control bg-surface-2" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-control bg-surface-2" />
      </div>

      <div className="space-y-3 rounded-surface border border-border bg-surface-1 p-5">
        <div className="h-5 w-40 animate-pulse rounded-control bg-surface-2" />
        <div className="h-4 w-full animate-pulse rounded-control bg-surface-2" />
        <div className="h-4 w-2/3 animate-pulse rounded-control bg-surface-2" />
      </div>

      <div className="space-y-0 border-t border-border">
        <div className="flex items-center justify-between border-b border-border py-4">
          <div className="space-y-2">
            <div className="h-4 w-56 animate-pulse rounded-control bg-surface-2" />
            <div className="h-3 w-36 animate-pulse rounded-control bg-surface-2" />
          </div>
          <div className="h-6 w-20 animate-pulse rounded-chip bg-surface-2" />
        </div>
        <div className="flex items-center justify-between border-b border-border py-4">
          <div className="space-y-2">
            <div className="h-4 w-48 animate-pulse rounded-control bg-surface-2" />
            <div className="h-3 w-32 animate-pulse rounded-control bg-surface-2" />
          </div>
          <div className="h-6 w-20 animate-pulse rounded-chip bg-surface-2" />
        </div>
        <div className="flex items-center justify-between border-b border-border py-4">
          <div className="space-y-2">
            <div className="h-4 w-64 animate-pulse rounded-control bg-surface-2" />
            <div className="h-3 w-40 animate-pulse rounded-control bg-surface-2" />
          </div>
          <div className="h-6 w-20 animate-pulse rounded-chip bg-surface-2" />
        </div>
      </div>
    </main>
  );
}
