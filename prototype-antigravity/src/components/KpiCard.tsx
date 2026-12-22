import type { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  subtext?: string;
  highlight?: 'default' | 'accent' | 'good' | 'muted';
  badge?: ReactNode;
}

export function KpiCard({
  label,
  value,
  subtext,
  highlight = 'default',
  badge,
}: KpiCardProps) {
  const cardTone =
    highlight === 'accent'
      ? 'border-accent/30 bg-gradient-to-br from-white to-accent-soft/45'
      : highlight === 'good'
        ? 'border-good/25 bg-gradient-to-br from-white to-good-soft/50'
        : 'border-border bg-card';

  const valueTone =
    highlight === 'accent'
      ? 'text-accent'
      : highlight === 'good'
        ? 'text-good'
        : highlight === 'muted'
          ? 'text-baseline'
          : 'text-ink';

  return (
    <div className={`ledger-card ${cardTone} p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted leading-snug">
          {label}
        </span>
        {badge}
      </div>
      <div className={`font-display text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums leading-none ${valueTone}`}>
        {value}
      </div>
      {subtext && (
        <p className="text-xs text-muted leading-relaxed m-0">{subtext}</p>
      )}
    </div>
  );
}
