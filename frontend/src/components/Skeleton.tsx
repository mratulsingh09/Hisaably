export function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl border border-[#27272a] bg-[#16161a] p-5 ${className}`}
    >
      <div className="h-3.5 w-24 rounded bg-zinc-800" />
      <div className="mt-3 h-7 w-32 rounded bg-zinc-800" />
      <div className="mt-2 h-3 w-20 rounded bg-zinc-800/70" />
    </div>
  );
}

export function SkeletonRow() {
  return (
    <div className="flex animate-pulse items-center justify-between border-b border-[#27272a] px-4 py-3.5">
      <div className="space-y-2">
        <div className="h-4 w-40 rounded bg-zinc-800" />
        <div className="h-3 w-24 rounded bg-zinc-800/70" />
      </div>
      <div className="h-4 w-20 rounded bg-zinc-800" />
    </div>
  );
}
