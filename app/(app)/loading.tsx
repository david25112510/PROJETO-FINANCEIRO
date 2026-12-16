export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6 p-4">
      <p className="text-sm text-graphite-500">Carregando página…</p>
      <div aria-hidden="true" className="space-y-6 motion-safe:animate-pulse">
        <div className="h-9 w-56 rounded-xl bg-graphite-100" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map(i => <div key={i} className="h-28 rounded-2xl border border-graphite-200 bg-surface" />)}
        </div>
        <div className="h-64 rounded-2xl border border-graphite-200 bg-surface" />
      </div>
    </div>
  );
}
