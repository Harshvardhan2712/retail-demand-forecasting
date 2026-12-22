import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Info, Search, SlidersHorizontal } from 'lucide-react';
import {
  RULE_META,
  RULE_ORDER,
  formatCurrency,
  formatFullDate,
  formatNumber,
  formatPct,
  formatShortDate,
  type RuleKey,
  type SummaryData,
} from '../lib/data';
import { KpiCard } from './KpiCard';
import type { TabKey } from './Shell';

interface DailyPoint {
  isoDate: string;
  shortDate: string;
  fullDate: string;
  actual: number;
  forecast: number;
  diff: number;
}

interface RuleBarPoint {
  key: RuleKey;
  label: string;
  shortLabel: string;
  cost: number;
  lostUnits: number;
  leftUnits: number;
  demandServedPct: number;
  color: string;
  diffVsModel: number;
}

function formatSignedNumber(value: number, decimals = 0): string {
  const abs = Math.abs(value);
  const formatted = formatNumber(abs, decimals);
  if (Math.abs(value) < 0.05) {
    return formatted;
  }
  return value > 0 ? `+${formatted}` : `−${formatted}`;
}

function formatPctTrimmed(fraction: number): string {
  const pct = fraction * 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function DailyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DailyPoint }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const point = payload[0].payload;
  const isUnder = point.diff > 0;
  const isExact = Math.abs(point.diff) < 0.05;

  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-md text-xs min-w-[190px]">
      <div className="font-semibold text-ink mb-1.5">{point.fullDate}</div>
      <div className="flex items-center justify-between gap-4 py-0.5">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <span className="w-2.5 h-0.5 bg-ink rounded-full" aria-hidden="true" />
          Actual demand
        </span>
        <span className="font-mono-data font-semibold text-ink">
          {formatNumber(point.actual)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 py-0.5">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <span
            className="w-2.5 h-0.5 bg-accent rounded-full"
            aria-hidden="true"
          />
          Model forecast
        </span>
        <span className="font-mono-data font-semibold text-accent">
          {formatNumber(point.forecast, 1)}
        </span>
      </div>
      <div className="mt-1.5 pt-1.5 border-t border-border flex items-center justify-between gap-4">
        <span className="text-muted">Difference</span>
        <span
          className={`font-mono-data font-medium ${
            isExact ? 'text-muted' : isUnder ? 'text-short' : 'text-accent'
          }`}
        >
          {formatSignedNumber(point.diff, 1)}
        </span>
      </div>
    </div>
  );
}

function RuleBarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: RuleBarPoint }>;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0].payload;

  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-md text-xs min-w-[205px]">
      <div className="flex items-center gap-2 font-semibold text-ink mb-1.5">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: item.color }}
          aria-hidden="true"
        />
        <span>{item.label}</span>
      </div>
      <div className="flex items-center justify-between gap-4 py-0.5">
        <span className="text-muted">28-day cost</span>
        <span className="font-mono-data font-semibold text-ink">
          {formatCurrency(item.cost)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 py-0.5">
        <span className="text-muted">Demand served</span>
        <span className="font-mono-data font-medium text-ink">
          {formatPct(item.demandServedPct)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 py-0.5">
        <span className="text-muted">Units short</span>
        <span className="font-mono-data text-muted">
          {formatNumber(item.lostUnits)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 py-0.5">
        <span className="text-muted">Units left over</span>
        <span className="font-mono-data text-muted">
          {formatNumber(item.leftUnits)}
        </span>
      </div>
    </div>
  );
}

export function Overview({
  summary,
  totalSold,
  onNavigate,
}: {
  summary: SummaryData;
  totalSold: number;
  onNavigate: (tab: TabKey) => void;
}) {
  const modelSafety = summary.rules.model_safety;
  const avgSafety = summary.rules.average_safety;
  const avgNoSafety = summary.rules.average_no_safety;

  const savingVsAvgSafety = avgSafety.cost - modelSafety.cost;
  const pctVsAvgSafety =
    avgSafety.cost > 0 ? (savingVsAvgSafety / avgSafety.cost) * 100 : 0;

  const savingVsNone = avgNoSafety.cost - modelSafety.cost;
  const pctVsNone =
    avgNoSafety.cost > 0 ? (savingVsNone / avgNoSafety.cost) * 100 : 0;

  const dayCount = summary.store_daily.dates.length;
  const dateRangeText = `${formatShortDate(summary.test_start)} to ${formatFullDate(summary.test_end)}`;

  const { dailyData, weeklyTicks, yMax, peakDay } = useMemo(() => {
    const { dates, actual, forecast } = summary.store_daily;
    const rows: DailyPoint[] = dates.map((isoDate, i) => {
      const actualVal = actual[i] ?? 0;
      const forecastVal = forecast[i] ?? 0;
      return {
        isoDate,
        shortDate: formatShortDate(isoDate),
        fullDate: formatFullDate(isoDate),
        actual: actualVal,
        forecast: forecastVal,
        diff: actualVal - forecastVal,
      };
    });

    const tickIndexes = new Set<number>();
    for (let i = 0; i < rows.length; i += 7) {
      tickIndexes.add(i);
    }
    if (rows.length > 0) {
      tickIndexes.add(rows.length - 1);
    }
    const ticks = Array.from(tickIndexes)
      .sort((a, b) => a - b)
      .map((i) => rows[i].shortDate);

    let maxVal = 0;
    let peak: DailyPoint | null = null;
    for (const row of rows) {
      if (row.actual > maxVal) {
        maxVal = row.actual;
        peak = row;
      }
      if (row.forecast > maxVal) {
        maxVal = row.forecast;
      }
    }
    const ceiling = Math.max(1000, Math.ceil((maxVal * 1.08) / 1000) * 1000);

    return { dailyData: rows, weeklyTicks: ticks, yMax: ceiling, peakDay: peak };
  }, [summary.store_daily]);

  const ruleRows: RuleBarPoint[] = useMemo(
    () =>
      RULE_ORDER.map((key) => {
        const meta = RULE_META[key];
        const metrics = summary.rules[key];
        return {
          key,
          label: meta.label,
          shortLabel: meta.shortLabel,
          cost: metrics.cost,
          lostUnits: metrics.lost_units,
          leftUnits: metrics.left_units,
          demandServedPct: metrics.demand_served_pct,
          color: meta.color,
          diffVsModel: metrics.cost - modelSafety.cost,
        };
      }),
    [summary.rules, modelSafety.cost]
  );

  const maxRuleCost = useMemo(
    () => Math.max(...ruleRows.map((r) => r.cost), 1),
    [ruleRows]
  );

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Hero / headline result band */}
      <section aria-labelledby="overview-headline" className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <h1
            id="overview-headline"
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink m-0"
          >
            {dayCount}-day backtest results
          </h1>
          <p className="text-sm text-muted m-0">
            Store {summary.store} · {formatNumber(summary.products)} products ·{' '}
            {dateRangeText}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            highlight="accent"
            label="Model + safety stock"
            value={formatCurrency(modelSafety.cost)}
            subtext={`${formatNumber(modelSafety.lost_units)} units short · ${formatNumber(modelSafety.left_units)} left over`}
          />
          <KpiCard
            highlight="accent"
            label="Demand served"
            value={formatPct(modelSafety.demand_served_pct)}
            subtext={`of ${formatNumber(totalSold)} units sold in ${dayCount} days`}
          />
          <KpiCard
            highlight="good"
            label="Model saving"
            value={`${formatPct(pctVsAvgSafety)} (${formatCurrency(savingVsAvgSafety)})`}
            subtext="vs. Average + safety stock (the model's real contribution)"
          />
          <KpiCard
            highlight="default"
            label="Forecast accuracy"
            value={`MAE ${summary.mae.toFixed(3)}`}
            subtext={`RMSE ${summary.rmse.toFixed(3)} daily units per product`}
          />
        </div>

        <div className="rounded-xl border border-border bg-subtle/75 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-muted leading-relaxed">
          <Info className="w-4 h-4 text-muted shrink-0 mt-0.5" aria-hidden="true" />
          <p className="m-0">
            Context: {formatCurrency(modelSafety.cost)} is{' '}
            <span className="font-semibold text-ink tabular-nums">
              {formatPct(pctVsNone)} ({formatCurrency(savingVsNone)})
            </span>{' '}
            lower than Average, no safety stock ({formatCurrency(avgNoSafety.cost)}) —{' '}
            <strong className="font-semibold text-ink">
              mostly from adding safety stock, not from the model.
            </strong>
          </p>
        </div>
      </section>

      {/* Asymmetric 2-column chart grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        {/* Daily store demand: Actual vs Forecast */}
        <div className="lg:col-span-7 ledger-card p-4 sm:p-5 flex flex-col gap-3 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-ink m-0">
                Daily store demand: Actual vs Forecast
              </h2>
              <p className="text-xs text-muted m-0 mt-0.5">
                Total daily units across {formatNumber(summary.products)} products ({dateRangeText})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted shrink-0">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-4 h-0.5 bg-ink rounded-full" aria-hidden="true" />
                Actual demand
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-4 h-0 border-t-2 border-dashed border-accent"
                  aria-hidden="true"
                />
                Model forecast
              </span>
            </div>
          </div>

          <div className="w-full h-[300px] min-w-0">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart
                data={dailyData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid vertical={false} stroke="#E6E3DC" />
                <XAxis
                  dataKey="shortDate"
                  ticks={weeklyTicks}
                  axisLine={{ stroke: '#E6E3DC' }}
                  tickLine={false}
                  tickMargin={8}
                  minTickGap={20}
                  tick={{ fill: '#5A6472', fontSize: 11 }}
                />
                <YAxis
                  domain={[0, yMax]}
                  width={44}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v === 0 ? '0' : `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`
                  }
                  tick={{ fill: '#5A6472', fontSize: 11 }}
                />
                <Tooltip
                  content={<DailyTooltip />}
                  cursor={{ stroke: '#D4D0C6', strokeDasharray: '3 3' }}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual demand"
                  stroke="#14181F"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: '#14181F', stroke: '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="Model forecast"
                  stroke="#0F5C5C"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={false}
                  activeDot={{ r: 4, fill: '#0F5C5C', stroke: '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {peakDay && (
            <p className="text-xs text-muted m-0 pt-2 border-t border-border">
              Peak day: <span className="font-medium text-ink">{peakDay.shortDate}</span>{' '}
              with{' '}
              <span className="font-mono-data text-ink">
                {formatNumber(peakDay.actual)}
              </span>{' '}
              units sold vs.{' '}
              <span className="font-mono-data text-accent">
                {formatNumber(peakDay.forecast, 0)}
              </span>{' '}
              forecast.
            </p>
          )}
        </div>

        {/* Cost of the three stocking rules */}
        <div className="lg:col-span-5 ledger-card p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="flex flex-col gap-3 min-w-0">
            <div>
              <h2 className="font-display text-base font-semibold text-ink m-0">
                Cost of the three stocking rules
              </h2>
              <p className="text-xs text-muted m-0 mt-0.5">
                Combined shortage and holding cost ({dayCount} days, lower is better)
              </p>
            </div>

            <div className="w-full h-[210px] min-w-0">
              <ResponsiveContainer width="100%" height={210}>
                <BarChart
                  data={ruleRows}
                  layout="vertical"
                  margin={{ top: 8, right: 68, left: 4, bottom: 8 }}
                >
                  <XAxis type="number" domain={[0, maxRuleCost]} hide />
                  <YAxis
                    type="category"
                    dataKey="shortLabel"
                    width={122}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#14181F', fontSize: 12, fontWeight: 500 }}
                  />
                  <Tooltip
                    content={<RuleBarTooltip />}
                    cursor={{ fill: 'rgba(15, 92, 92, 0.05)' }}
                  />
                  <Bar
                    dataKey="cost"
                    radius={[0, 6, 6, 0]}
                    barSize={32}
                    isAnimationActive={false}
                  >
                    {ruleRows.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                    <LabelList
                      dataKey="cost"
                      position="right"
                      offset={8}
                      formatter={(value: number | string) =>
                        formatCurrency(Number(value))
                      }
                      style={{
                        fill: '#14181F',
                        fontSize: 12,
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border-t border-border pt-3 flex flex-col gap-2">
            <p className="text-xs text-ink m-0 leading-relaxed">
              Model + safety saves{' '}
              <span className="font-semibold text-good tabular-nums">
                {formatCurrency(savingVsAvgSafety)} ({formatPct(pctVsAvgSafety)})
              </span>{' '}
              versus Average + safety over the same period.
            </p>
            <p className="text-xs text-muted m-0 leading-relaxed">
              {dayCount}-day backtest ({dateRangeText}). Costs are assumed (
              {formatPctTrimmed(summary.assumptions.margin)} margin,{' '}
              {formatPctTrimmed(summary.assumptions.weekly_holding)} weekly holding, z ={' '}
              {summary.assumptions.z.toFixed(2)}).
            </p>
          </div>
        </div>
      </section>

      {/* Comparison table */}
      <section className="ledger-card overflow-hidden min-w-0">
        <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-border flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <h2 className="font-display text-base font-semibold text-ink m-0">
            Comparison of stocking rules
          </h2>
          <p className="text-xs text-muted m-0">
            All rules evaluated across {formatNumber(summary.products)} products over{' '}
            {dayCount} days
          </p>
        </div>

        {/* Desktop & tablet table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-subtle/45 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th scope="col" className="text-left px-5 py-3">
                  Rule
                </th>
                <th scope="col" className="text-right px-4 py-3 whitespace-nowrap">
                  28-day cost
                </th>
                <th scope="col" className="text-right px-4 py-3 whitespace-nowrap">
                  vs. Model + safety
                </th>
                <th scope="col" className="text-right px-4 py-3 whitespace-nowrap">
                  Units short
                </th>
                <th scope="col" className="text-right px-4 py-3 whitespace-nowrap">
                  Units left over
                </th>
                <th scope="col" className="text-right px-5 py-3 whitespace-nowrap">
                  Demand served
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ruleRows.map((row) => {
                const isModel = row.key === 'model_safety';
                const isNoSafety = row.key === 'average_no_safety';
                return (
                  <tr
                    key={row.key}
                    className={isModel ? 'bg-accent-soft/45' : 'bg-card'}
                  >
                    <td className="px-5 py-3.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: row.color }}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-sm ${
                            isModel ? 'font-semibold text-ink' : 'font-medium text-ink'
                          }`}
                        >
                          {row.label}
                        </span>
                        {isModel && (
                          <span className="inline-flex items-center rounded-full bg-accent-soft text-accent border border-accent/20 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">
                            Lowest cost
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-data font-semibold text-ink whitespace-nowrap">
                      {formatCurrency(row.cost)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {isModel ? (
                        <span className="text-xs font-medium text-muted">—</span>
                      ) : (
                        <div className="flex flex-col items-end">
                          <span className="font-mono-data font-medium text-ink">
                            +{formatCurrency(row.diffVsModel)}
                          </span>
                          <span className="text-[11px] text-muted">
                            {isNoSafety
                              ? 'mostly safety stock'
                              : `model saves ${formatPct(pctVsAvgSafety)}`}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-data text-ink whitespace-nowrap">
                      {formatNumber(row.lostUnits)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-data text-ink whitespace-nowrap">
                      {formatNumber(row.leftUnits)}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono-data font-semibold whitespace-nowrap ${
                        isModel ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {formatPct(row.demandServedPct)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Phone stacked rows (no horizontal scroll at 390px) */}
        <div className="sm:hidden divide-y divide-border">
          {ruleRows.map((row) => {
            const isModel = row.key === 'model_safety';
            const isNoSafety = row.key === 'average_no_safety';
            return (
              <div
                key={row.key}
                className={`p-4 flex flex-col gap-3 ${
                  isModel ? 'bg-accent-soft/45' : 'bg-card'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: row.color }}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-ink leading-snug">
                      {row.label}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-data text-sm font-bold text-ink">
                      {formatCurrency(row.cost)}
                    </div>
                    <div className="text-[11px] text-muted tabular-nums">
                      {isModel
                        ? 'Lowest cost'
                        : `+${formatCurrency(row.diffVsModel)}${
                            isNoSafety ? ' (mostly safety)' : ''
                          }`}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/70 text-xs">
                  <div>
                    <div className="text-muted text-[11px]">Short</div>
                    <div className="font-mono-data font-medium text-ink">
                      {formatNumber(row.lostUnits)}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted text-[11px]">Left over</div>
                    <div className="font-mono-data font-medium text-ink">
                      {formatNumber(row.leftUnits)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-muted text-[11px]">Served</div>
                    <div
                      className={`font-mono-data font-semibold ${
                        isModel ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {formatPct(row.demandServedPct)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom action links row */}
      <section
        aria-label="Next steps"
        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="ledger-card group p-4 text-left flex items-center justify-between gap-4 cursor-pointer transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                Explore products
              </div>
              <p className="text-xs text-muted m-0 mt-0.5 leading-relaxed">
                Search all {formatNumber(summary.products)} products and inspect weekly stock plans.
              </p>
            </div>
          </div>
          <ArrowRight
            className="w-4 h-4 text-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('whatif')}
          className="ledger-card group p-4 text-left flex items-center justify-between gap-4 cursor-pointer transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                Adjust cost assumptions
              </div>
              <p className="text-xs text-muted m-0 mt-0.5 leading-relaxed">
                Change margin, holding cost, and safety level (z) to see live results.
              </p>
            </div>
          </div>
          <ArrowRight
            className="w-4 h-4 text-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </button>
      </section>
    </div>
  );
}
