import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Info,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  RULE_META,
  RULE_ORDER,
  computeRuleTotals,
  formatCurrency,
  formatFullDate,
  formatNumber,
  formatPct,
  formatShortDate,
} from '../lib/data';
import type { Assumptions, ProductData, RuleKey, SummaryData } from '../lib/data';

interface ChartDatum {
  key: RuleKey;
  label: string;
  shortLabel: string;
  currentCost: number;
  defaultCost: number;
  deltaCost: number;
  demandServedPct: number;
  lostUnits: number;
  leftUnits: number;
}

interface CustomTickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
}

function WrappedRuleTick({ x = 0, y = 0, payload }: CustomTickProps) {
  const value = payload?.value ?? '';
  const parts =
    value === 'Average, no safety'
      ? ['Average,', 'no safety']
      : value === 'Average + safety'
        ? ['Average', '+ safety']
        : ['Model', '+ safety'];

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={14}
        textAnchor="middle"
        fill="#5A6472"
        fontSize={12}
        fontWeight={500}
      >
        <tspan x={0} dy={0}>
          {parts[0]}
        </tspan>
        <tspan x={0} dy={14}>
          {parts[1]}
        </tspan>
      </text>
    </g>
  );
}

interface CostTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
}

function CostComparisonTooltip({ active, payload }: CostTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const row = payload[0].payload;
  const roundedDelta = Math.round(row.deltaCost);
  const deltaText =
    roundedDelta === 0
      ? 'No change vs default'
      : roundedDelta > 0
        ? `+${formatCurrency(roundedDelta)} vs default`
        : `${formatCurrency(roundedDelta)} vs default`;

  return (
    <div className="rounded-xl border border-border bg-white px-3.5 py-2.5 shadow-md text-xs text-ink min-w-[200px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-border">
        <span className="font-semibold">{row.label}</span>
        {row.key === 'average_no_safety' && (
          <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted">
            Always z = 0
          </span>
        )}
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="inline-block h-2 w-2 rounded-sm bg-accent" />
            Current settings
          </span>
          <span className="font-semibold font-mono-data">
            {formatCurrency(Math.round(row.currentCost))}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="inline-block h-2 w-2 rounded-sm border border-[#94A3B8] bg-[#E8E6DF]" />
            Default settings
          </span>
          <span className="font-mono-data text-muted">
            {formatCurrency(Math.round(row.defaultCost))}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-border/70">
          <span className="text-muted">Change</span>
          <span
            className={`font-medium font-mono-data ${
              roundedDelta > 0
                ? 'text-short'
                : roundedDelta < 0
                  ? 'text-good'
                  : 'text-muted'
            }`}
          >
            {deltaText}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1.5 text-[11px] text-muted border-t border-border/70">
          <div>
            <div>Served</div>
            <div className="font-medium text-ink">{formatPct(row.demandServedPct, 1)}</div>
          </div>
          <div>
            <div>Short</div>
            <div className="font-medium text-ink">{formatNumber(row.lostUnits)}</div>
          </div>
          <div>
            <div>Left</div>
            <div className="font-medium text-ink">{formatNumber(row.leftUnits)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function sliderFillStyle(value: number, min: number, max: number) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return {
    background: `linear-gradient(to right, #0F5C5C 0%, #0F5C5C ${pct}%, #E6E3DC ${pct}%, #E6E3DC 100%)`,
  };
}

function formatAxisDollar(value: number): string {
  if (value === 0) return '$0';
  if (value >= 1000) {
    const k = value / 1000;
    return Number.isInteger(k) ? `$${k}k` : `$${k.toFixed(1)}k`;
  }
  return `$${value}`;
}

export function WhatIf({
  products,
  summary,
}: {
  products: ProductData[];
  summary: SummaryData;
}) {
  const defaults = summary.assumptions;
  const [assumptions, setAssumptions] = useState<Assumptions>(() => ({
    margin: defaults.margin,
    weekly_holding: defaults.weekly_holding,
    z: defaults.z,
  }));

  const isDefault =
    Math.abs(assumptions.margin - defaults.margin) < 1e-9 &&
    Math.abs(assumptions.weekly_holding - defaults.weekly_holding) < 1e-9 &&
    Math.abs(assumptions.z - defaults.z) < 1e-9;

  const current = useMemo(
    () => computeRuleTotals(products, assumptions),
    [products, assumptions]
  );

  const defaultComputed = useMemo(
    () => computeRuleTotals(products, defaults),
    [products, defaults]
  );

  const maxSummaryDiff = useMemo(() => {
    const maxAbs = Math.max(
      ...RULE_ORDER.map((key) =>
        Math.abs(defaultComputed[key].cost - summary.rules[key].cost)
      )
    );
    return Math.ceil(maxAbs);
  }, [defaultComputed, summary.rules]);

  const savingVsAvgSafety = current.average_safety.cost - current.model_safety.cost;
  const savingVsAvgSafetyPct =
    current.average_safety.cost > 0
      ? (savingVsAvgSafety / current.average_safety.cost) * 100
      : 0;

  const savingVsAvgNoSafety =
    current.average_no_safety.cost - current.model_safety.cost;
  const savingVsAvgNoSafetyPct =
    current.average_no_safety.cost > 0
      ? (savingVsAvgNoSafety / current.average_no_safety.cost) * 100
      : 0;

  const chartData: ChartDatum[] = useMemo(
    () =>
      RULE_ORDER.map((key) => {
        const meta = RULE_META[key];
        const curr = current[key];
        const base = defaultComputed[key];
        return {
          key,
          label: meta.label,
          shortLabel: meta.shortLabel,
          currentCost: curr.cost,
          defaultCost: base.cost,
          deltaCost: curr.cost - base.cost,
          demandServedPct: curr.demand_served_pct,
          lostUnits: curr.lost_units,
          leftUnits: curr.left_units,
        };
      }),
    [current, defaultComputed]
  );

  const periodText = `${formatShortDate(summary.test_start)} to ${formatFullDate(
    summary.test_end
  )}`;

  const handleReset = () => {
    setAssumptions({
      margin: defaults.margin,
      weekly_holding: defaults.weekly_holding,
      z: defaults.z,
    });
  };

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Intro & sliders panel */}
      <section className="ledger-card p-4 sm:p-6 min-w-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pb-4 border-b border-border">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-accent mb-1">
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                Cost &amp; safety assumptions
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              Test your own assumptions
            </h1>
            <p className="mt-1 text-sm text-muted max-w-2xl">
              Adjust margin, weekly holding cost, and safety level to recalculate all{' '}
              <span className="font-medium text-ink tabular-nums">
                {formatNumber(summary.products)}
              </span>{' '}
              products live across the 28-day backtest ({periodText}).
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            disabled={isDefault}
            className="inline-flex items-center justify-center gap-1.5 self-start shrink-0 rounded-lg border border-border-strong bg-white px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to defaults
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 pt-5">
          {/* Margin slider */}
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="whatif-margin"
                className="text-sm font-semibold text-ink"
              >
                Margin
              </label>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono-data text-sm font-semibold text-accent">
                {formatPct(assumptions.margin * 100, 0)}
              </span>
            </div>
            <input
              id="whatif-margin"
              type="range"
              min={0.05}
              max={0.8}
              step={0.01}
              value={assumptions.margin}
              onChange={(e) =>
                setAssumptions((prev) => ({
                  ...prev,
                  margin: Number(e.target.value),
                }))
              }
              style={sliderFillStyle(assumptions.margin, 0.05, 0.8)}
              className="ledger-slider"
              aria-describedby="whatif-margin-help"
            />
            <div className="flex items-center justify-between text-[11px] font-mono-data text-muted">
              <span>5%</span>
              <span>Default {formatPct(defaults.margin * 100, 0)}</span>
              <span>80%</span>
            </div>
            <p id="whatif-margin-help" className="text-xs text-muted leading-relaxed">
              Cost of each lost sale (<span className="font-mono-data text-ink">price × margin</span>). Higher margin makes running short more expensive.
            </p>
          </div>

          {/* Weekly holding cost slider */}
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="whatif-holding"
                className="text-sm font-semibold text-ink"
              >
                Weekly holding cost
              </label>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono-data text-sm font-semibold text-accent">
                {formatPct(assumptions.weekly_holding * 100, 1)}
              </span>
            </div>
            <input
              id="whatif-holding"
              type="range"
              min={0}
              max={0.15}
              step={0.005}
              value={assumptions.weekly_holding}
              onChange={(e) =>
                setAssumptions((prev) => ({
                  ...prev,
                  weekly_holding: Number(e.target.value),
                }))
              }
              style={sliderFillStyle(assumptions.weekly_holding, 0, 0.15)}
              className="ledger-slider"
              aria-describedby="whatif-holding-help"
            />
            <div className="flex items-center justify-between text-[11px] font-mono-data text-muted">
              <span>0%</span>
              <span>Default {formatPct(defaults.weekly_holding * 100, 1)}</span>
              <span>15%</span>
            </div>
            <p id="whatif-holding-help" className="text-xs text-muted leading-relaxed">
              Cost of each unsold unit left over (<span className="font-mono-data text-ink">price × weekly holding</span>). Higher holding cost penalises excess stock.
            </p>
          </div>

          {/* Safety level (z) slider */}
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="whatif-z" className="text-sm font-semibold text-ink">
                Safety level (z)
              </label>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono-data text-sm font-semibold text-accent">
                {assumptions.z.toFixed(2)}
              </span>
            </div>
            <input
              id="whatif-z"
              type="range"
              min={0}
              max={2.5}
              step={0.02}
              value={assumptions.z}
              onChange={(e) =>
                setAssumptions((prev) => ({
                  ...prev,
                  z: Number(e.target.value),
                }))
              }
              style={sliderFillStyle(assumptions.z, 0, 2.5)}
              className="ledger-slider"
              aria-describedby="whatif-z-help"
            />
            <div className="flex items-center justify-between text-[11px] font-mono-data text-muted">
              <span>0.00</span>
              <span>Default {defaults.z.toFixed(2)}</span>
              <span>2.50</span>
            </div>
            <p id="whatif-z-help" className="text-xs text-muted leading-relaxed">
              Higher z holds more buffer stock for Model + safety and Average + safety. &ldquo;Average, no safety stock&rdquo; always uses z = 0.
            </p>
          </div>
        </div>

        {isDefault ? (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-border bg-subtle/75 px-3.5 py-2.5 text-xs text-muted">
            <Info className="h-4 w-4 shrink-0 text-accent mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Showing default assumptions. Live product-level totals (
              <span className="font-mono-data text-ink">
                {formatCurrency(Math.round(defaultComputed.model_safety.cost))}
              </span>
              ,{' '}
              <span className="font-mono-data text-ink">
                {formatCurrency(Math.round(defaultComputed.average_safety.cost))}
              </span>
              ,{' '}
              <span className="font-mono-data text-ink">
                {formatCurrency(Math.round(defaultComputed.average_no_safety.cost))}
              </span>
              ) match the <span className="font-mono-data text-ink">summary.json</span>{' '}
              backtest report within{' '}
              <span className="font-mono-data text-ink">
                {formatCurrency(maxSummaryDiff)}
              </span>{' '}
              due to rounding exported weekly forecasts to 1 decimal place.
            </p>
          </div>
        ) : (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-accent/25 bg-accent-soft/50 px-3.5 py-2.5 text-xs text-ink">
            <Info className="h-4 w-4 shrink-0 text-accent mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Custom assumptions active ({formatPct(assumptions.margin * 100, 0)} margin ·{' '}
              {formatPct(assumptions.weekly_holding * 100, 1)} weekly holding · z ={' '}
              {assumptions.z.toFixed(2)}). Cards and chart show live totals compared against
              the default backtest ({formatPct(defaults.margin * 100, 0)} ·{' '}
              {formatPct(defaults.weekly_holding * 100, 1)} · z = {defaults.z.toFixed(2)}).
            </p>
          </div>
        )}
      </section>

      {/* Three rule comparison cards */}
      <section aria-label="Recalculated rule totals" className="grid grid-cols-1 md:grid-cols-3 gap-4 min-w-0">
        {RULE_ORDER.map((key) => {
          const meta = RULE_META[key];
          const metrics = current[key];
          const base = defaultComputed[key];
          const diff = metrics.cost - base.cost;
          const roundedDiff = Math.round(diff);
          const isModel = key === 'model_safety';
          const isNoSafety = key === 'average_no_safety';

          const deltaBadge = isDefault ? (
            <span className="inline-flex items-center rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
              At default
            </span>
          ) : roundedDiff === 0 ? (
            <span className="inline-flex items-center rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
              Unchanged ($0)
            </span>
          ) : roundedDiff > 0 ? (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-short-soft px-2 py-0.5 text-[11px] font-medium text-short tabular-nums">
              <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              +{formatCurrency(roundedDiff)} vs default
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-good-soft px-2 py-0.5 text-[11px] font-medium text-good tabular-nums">
              <ArrowDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              {formatCurrency(roundedDiff)} vs default
            </span>
          );

          return (
            <article
              key={key}
              className={`ledger-card p-5 flex flex-col min-w-0 ${
                isModel ? 'border-accent/45 bg-gradient-to-b from-accent-soft/35 to-white' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-ink leading-snug">
                    {meta.label}
                  </h2>
                </div>
                {isModel && (
                  <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    Model
                  </span>
                )}
                {isNoSafety && (
                  <span className="shrink-0 rounded-full border border-border-strong bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted">
                    Always z = 0
                  </span>
                )}
              </div>

              <div className="text-[11px] font-medium uppercase tracking-wide text-muted">
                28-day cost
              </div>
              <div className="mt-0.5 font-display text-3xl font-semibold tracking-tight text-ink tabular-nums">
                {formatCurrency(Math.round(metrics.cost))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 min-h-[22px]">
                {deltaBadge}
                {isNoSafety && (
                  <span className="text-[11px] text-muted">Unaffected by z slider</span>
                )}
              </div>

              <dl className="mt-4 pt-3.5 border-t border-border space-y-2 text-sm tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Demand served</dt>
                  <dd className="font-semibold text-ink">
                    {formatPct(metrics.demand_served_pct, 1)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Units short</dt>
                  <dd className="font-medium text-ink">
                    {formatNumber(metrics.lost_units)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Units left over</dt>
                  <dd className="font-medium text-ink">
                    {formatNumber(metrics.left_units)}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </section>

      {/* Headline model saving callout strip */}
      <section
        aria-label="Model cost saving"
        className={`rounded-[14px] border px-4 py-4 sm:px-5 sm:py-4 min-w-0 ${
          savingVsAvgSafety >= 0
            ? 'border-good/25 bg-good-soft'
            : 'border-short/25 bg-short-soft'
        }`}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div
              className={`text-xs font-semibold uppercase tracking-wide ${
                savingVsAvgSafety >= 0 ? 'text-good' : 'text-short'
              }`}
            >
              Model vs Average + safety stock
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink tabular-nums">
                {formatPct(Math.abs(savingVsAvgSafetyPct), 1)} (
                {formatCurrency(Math.round(Math.abs(savingVsAvgSafety)))})
              </span>
              <span className="text-sm font-medium text-ink">
                {savingVsAvgSafety >= 0 ? 'saved' : 'higher cost'}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-muted">
              This is the model&apos;s contribution at these assumptions.
            </p>
          </div>

          {savingVsAvgSafety < 0 && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-short shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              Average + safety costs less here
            </div>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-black/8 text-xs text-muted leading-relaxed">
          <span className="font-medium text-ink">vs Average, no safety stock:</span>{' '}
          <span className="font-mono-data text-ink">
            {formatPct(Math.abs(savingVsAvgNoSafetyPct), 1)} (
            {formatCurrency(Math.round(Math.abs(savingVsAvgNoSafety)))})
          </span>{' '}
          {savingVsAvgNoSafety >= 0 ? 'lower' : 'higher'} — mostly from adding safety
          stock, not from the model.
        </div>
      </section>

      {/* Live Recharts comparison + Formula card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        <section className="ledger-card p-4 sm:p-5 lg:col-span-7 min-w-0">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-semibold text-ink">
                28-day cost: Current vs default settings
              </h2>
              <p className="text-xs text-muted mt-0.5 tabular-nums">
                Current: {formatPct(assumptions.margin * 100, 0)} margin ·{' '}
                {formatPct(assumptions.weekly_holding * 100, 1)} holding · z ={' '}
                {assumptions.z.toFixed(2)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-accent" />
                Current settings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs border border-[#94A3B8] bg-[#E8E6DF]" />
                Default settings
              </span>
            </div>
          </div>

          <div className="w-full h-[265px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 12, left: 0, bottom: 26 }}
                barGap={6}
                barCategoryGap="24%"
              >
                <CartesianGrid
                  stroke="#E6E3DC"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  axisLine={{ stroke: '#E6E3DC' }}
                  tickLine={false}
                  interval={0}
                  tick={<WrappedRuleTick />}
                />
                <YAxis
                  tickFormatter={formatAxisDollar}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#5A6472', fontSize: 12 }}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(240, 238, 232, 0.55)' }}
                  content={<CostComparisonTooltip />}
                />
                <Bar
                  dataKey="defaultCost"
                  name="Default settings"
                  fill="#E8E6DF"
                  stroke="#94A3B8"
                  strokeWidth={1}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="currentCost"
                  name="Current settings"
                  fill="#0F5C5C"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ledger-card p-4 sm:p-5 lg:col-span-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center gap-2 text-accent mb-1">
              <Calculator className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                Formula reference
              </span>
            </div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-ink">
              How costs are calculated
            </h2>
            <p className="mt-1 text-xs text-muted">
              Applied to every product and every week of the 28-day backtest.
            </p>

            <div className="mt-4 rounded-xl border border-border bg-subtle/70 p-3.5 sm:p-4 space-y-2.5 font-mono-data text-[12px] sm:text-[13px] text-ink">
              <div className="break-words">
                <span className="text-accent font-semibold">stock</span> = round_half_to_even(forecast + z × sigma)
              </div>
              <div className="break-words">
                <span className="text-short font-semibold">short</span> = max(0, sold − stock)
              </div>
              <div className="break-words">
                <span className="text-muted font-semibold">left</span> = max(0, stock − sold)
              </div>
              <div className="pt-2 border-t border-border break-words">
                <span className="font-semibold">cost</span> = short × price × margin + left × price × weekly_holding
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs text-muted leading-relaxed">
            Average rules use the 4-week average instead of the weekly forecast.
            &ldquo;Average, no safety stock&rdquo; always uses z = 0. All costs are assumed
            for this 28-day backtest ({periodText}).
          </p>
        </section>
      </div>
    </div>
  );
}
