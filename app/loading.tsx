/** Shown at once while a page's server data loads, so a click never looks stuck. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-8" aria-busy="true" aria-label="กำลังโหลด">
      <div className="mb-6 h-8 w-56 animate-pulse rounded-lg bg-black/5" />
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="ft-card h-40 animate-pulse p-5" />
        ))}
      </div>
      <div className="ft-card mt-5 h-64 animate-pulse" />
    </div>
  );
}
