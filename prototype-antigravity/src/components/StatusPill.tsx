interface StatusPillProps {
  status: 'short' | 'enough';
  units?: number;
}

export function StatusPill({ status, units }: StatusPillProps) {
  if (status === 'short') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-short-soft text-short border border-short/20 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums">
        <span className="w-1.5 h-1.5 rounded-full bg-short shrink-0" aria-hidden="true" />
        Short{typeof units === 'number' && units > 0 ? ` (${units})` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-good-soft text-good border border-good/20 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-good shrink-0" aria-hidden="true" />
      Enough
    </span>
  );
}
