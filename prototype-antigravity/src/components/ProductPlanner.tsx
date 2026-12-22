import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Package,
  Search,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  addDaysUtc,
  computeProductWeeks,
  formatCurrency,
  formatFullDate,
  formatNumber,
  formatPct,
  formatShortDate,
  getTestWeekRanges,
  parseIsoDateUtc,
  type CategoryFilter,
  type ProductData,
  type SummaryData,
} from '../lib/data';
import { StatusPill } from './StatusPill';

type StatusFilter = 'ALL' | 'SHORT' | 'ENOUGH';

interface ProductMeta {
  product: ProductData;
  idLower: string;
  totalSold: number;
  totalStock: number;
  totalShort: number;
  hasShortfall: boolean;
  servedPct: number;
  priceLabel: string;
}

interface ChartPoint {
  iso: string;
  shortDate: string;
  fullDate: string;
  phase: 'History' | 'Backtest';
  history: number | null;
  actual: number | null;
  forecast: number | null;
}

const PAGE_SIZE = 40;

const CATEGORY_OPTIONS: { value: CategoryFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'FOODS', label: 'FOODS' },
  { value: 'HOBBIES', label: 'HOBBIES' },
  { value: 'HOUSEHOLD', label: 'HOUSEHOLD' },
];

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'SHORT', label: 'Had shortfall' },
  { value: 'ENOUGH', label: 'Enough all 4 weeks' },
];

function toIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatPriceLabel(weeks: ProductData['weeks']): string {
  if (weeks.length === 0) return '—';
  let min = weeks[0].price;
  let max = weeks[0].price;
  for (let i = 1; i < weeks.length; i++) {
    const p = weeks[i].price;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  if (Math.abs(max - min) < 0.005) {
    return formatCurrency(min, 2);
  }
  return `${formatCurrency(min, 2)}–${formatCurrency(max, 2)}`;
}

function formatHoldingPct(value: number): string {
  const pct = value * 100;
  return formatPct(pct, Math.abs(pct % 1) < 0.001 ? 0 : 1);
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
}

function ProductChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const isBacktest = point.phase === 'Backtest';
  const diff =
    isBacktest && point.actual !== null && point.forecast !== null
      ? point.actual - point.forecast
      : null;

  return (
    <div className="rounded-xl border border-border bg-white px-3.5 py-2.5 shadow-lg text-xs text-ink max-w-[220px]">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="font-semibold text-ink">{point.fullDate}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
            isBacktest
              ? 'bg-accent-soft text-accent'
              : 'bg-subtle text-muted'
          }`}
        >
          {point.phase}
        </span>
      </div>
      {isBacktest ? (
        <div className="flex flex-col gap-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="w-2 h-2 rounded-full bg-ink shrink-0" />
              Actual sold
            </span>
            <span className="font-mono-data font-semibold text-ink">
              {point.actual !== null ? formatNumber(point.actual) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
              Model forecast
            </span>
            <span className="font-mono-data font-semibold text-accent">
              {point.forecast !== null ? formatNumber(point.forecast, 2) : '—'}
            </span>
          </div>
          {diff !== null && (
            <div className="flex items-center justify-between gap-4 pt-1 mt-0.5 border-t border-border">
              <span className="text-muted">Actual − Forecast</span>
              <span className="font-mono-data font-medium text-ink">
                {diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2)}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4 tabular-nums">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="w-2 h-2 rounded-full bg-[#94A3B8] shrink-0" />
            Past sales
          </span>
          <span className="font-mono-data font-semibold text-ink">
            {point.history !== null ? formatNumber(point.history) : '—'}
          </span>
        </div>
      )}
    </div>
  );
}

interface BacktestLabelProps {
  viewBox?: { x?: number; y?: number };
}

function BacktestStartLabel({ viewBox }: BacktestLabelProps) {
  const x = viewBox?.x;
  const y = viewBox?.y;
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  return (
    <text
      x={x - 6}
      y={Math.max(12, y - 8)}
      textAnchor="end"
      fill="#0F5C5C"
      fontSize={11}
      fontWeight={600}
    >
      Backtest start
    </text>
  );
}

interface ProductListRowProps {
  item: ProductMeta;
  selected: boolean;
  onSelect: (id: string) => void;
}

function ProductListRow({ item, selected, onSelect }: ProductListRowProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item.product.id)}
      aria-pressed={selected}
      className={`w-full text-left px-3.5 py-3 transition-colors border rounded-xl flex items-center justify-between gap-2.5 min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
        selected
          ? 'bg-accent-soft border-accent text-ink shadow-xs'
          : 'bg-white border-transparent hover:bg-subtle/60 hover:border-border text-ink'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="font-mono-data text-[13px] font-semibold text-ink truncate">
          {item.product.id}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted tabular-nums">
          <span className="font-medium">{item.product.category}</span>
          <span aria-hidden="true" className="text-border-strong">
            ·
          </span>
          <span>{formatNumber(item.totalSold)} sold</span>
        </div>
      </div>
      <div className="shrink-0">
        <StatusPill status={item.hasShortfall ? 'short' : 'enough'} />
      </div>
    </button>
  );
}

export function ProductPlanner({
  products,
  summary,
}: {
  products: ProductData[];
  summary: SummaryData;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    () => products[0]?.id ?? ''
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const weekRanges = useMemo(
    () => getTestWeekRanges(summary.test_start),
    [summary.test_start]
  );

  const productMetas = useMemo<ProductMeta[]>(() => {
    return products.map((product) => {
      let totalSold = 0;
      let totalStock = 0;
      let totalShort = 0;
      for (let i = 0; i < product.weeks.length; i++) {
        const wk = product.weeks[i];
        totalSold += wk.sold;
        totalStock += wk.stock;
        if (wk.sold > wk.stock) {
          totalShort += wk.sold - wk.stock;
        }
      }
      return {
        product,
        idLower: product.id.toLowerCase(),
        totalSold,
        totalStock,
        totalShort,
        hasShortfall: totalShort > 0,
        servedPct:
          totalSold > 0 ? ((totalSold - totalShort) / totalSold) * 100 : 100,
        priceLabel: formatPriceLabel(product.weeks),
      };
    });
  }, [products]);

  const { categoryCounts, statusCounts, filteredMetas } = useMemo(() => {
    const catCounts: Record<CategoryFilter, number> = {
      ALL: 0,
      FOODS: 0,
      HOBBIES: 0,
      HOUSEHOLD: 0,
    };
    const statCounts: Record<StatusFilter, number> = {
      ALL: 0,
      SHORT: 0,
      ENOUGH: 0,
    };
    const filtered: ProductMeta[] = [];

    for (let i = 0; i < productMetas.length; i++) {
      const meta = productMetas[i];
      const matchesSearch =
        normalizedQuery === '' || meta.idLower.includes(normalizedQuery);
      if (!matchesSearch) continue;

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'SHORT' && meta.hasShortfall) ||
        (statusFilter === 'ENOUGH' && !meta.hasShortfall);

      if (matchesStatus) {
        catCounts.ALL += 1;
        catCounts[meta.product.category] += 1;
      }

      const matchesCategory =
        categoryFilter === 'ALL' || meta.product.category === categoryFilter;

      if (matchesCategory) {
        statCounts.ALL += 1;
        if (meta.hasShortfall) {
          statCounts.SHORT += 1;
        } else {
          statCounts.ENOUGH += 1;
        }
      }

      if (matchesCategory && matchesStatus) {
        filtered.push(meta);
      }
    }

    return {
      categoryCounts: catCounts,
      statusCounts: statCounts,
      filteredMetas: filtered,
    };
  }, [productMetas, normalizedQuery, categoryFilter, statusFilter]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [normalizedQuery, categoryFilter, statusFilter]);

  const activeMeta = useMemo<ProductMeta | null>(() => {
    if (filteredMetas.length === 0) return null;
    const found = filteredMetas.find((item) => item.product.id === selectedId);
    return found ?? filteredMetas[0];
  }, [filteredMetas, selectedId]);

  useEffect(() => {
    if (activeMeta && activeMeta.product.id !== selectedId) {
      setSelectedId(activeMeta.product.id);
    }
  }, [activeMeta, selectedId]);

  const visibleMetas = useMemo(
    () => filteredMetas.slice(0, visibleCount),
    [filteredMetas, visibleCount]
  );

  const remainingCount = filteredMetas.length - visibleMetas.length;

  const { chartData, tickIsos, testStartIso, testEndIso, chartRangeLabel } =
    useMemo(() => {
      if (!activeMeta) {
        return {
          chartData: [] as ChartPoint[],
          tickIsos: [] as string[],
          testStartIso: summary.test_start,
          testEndIso: summary.test_end,
          chartRangeLabel: '',
        };
      }

      const { history, actual, forecast } = activeMeta.product;
      const testStartDate = parseIsoDateUtc(summary.test_start);
      const points: ChartPoint[] = [];

      const historyLen = history.length;
      for (let i = 0; i < historyLen; i++) {
        const dt = addDaysUtc(testStartDate, i - historyLen);
        points.push({
          iso: toIsoDateUtc(dt),
          shortDate: formatShortDate(dt),
          fullDate: formatFullDate(dt),
          phase: 'History',
          history: history[i],
          actual: null,
          forecast: null,
        });
      }

      const testLen = Math.max(actual.length, forecast.length);
      for (let i = 0; i < testLen; i++) {
        const dt = addDaysUtc(testStartDate, i);
        points.push({
          iso: toIsoDateUtc(dt),
          shortDate: formatShortDate(dt),
          fullDate: formatFullDate(dt),
          phase: 'Backtest',
          history: null,
          actual: i < actual.length ? actual[i] : null,
          forecast: i < forecast.length ? forecast[i] : null,
        });
      }

      const startIso =
        testLen > 0 && points[historyLen]
          ? points[historyLen].iso
          : summary.test_start;
      const endIso =
        testLen > 0 && points[points.length - 1]
          ? points[points.length - 1].iso
          : summary.test_end;

      const candidateIndices = [
        0,
        Math.floor(historyLen / 3),
        Math.floor((historyLen * 2) / 3),
        historyLen,
        points.length - 1,
      ];
      const uniqueTicks: string[] = [];
      for (let i = 0; i < candidateIndices.length; i++) {
        const idx = candidateIndices[i];
        const pt = points[idx];
        if (pt && !uniqueTicks.includes(pt.iso)) {
          uniqueTicks.push(pt.iso);
        }
      }

      const rangeLabel =
        points.length > 0
          ? `${points[0].fullDate} – ${points[points.length - 1].fullDate}`
          : '';

      return {
        chartData: points,
        tickIsos: uniqueTicks,
        testStartIso: startIso,
        testEndIso: endIso,
        chartRangeLabel: rangeLabel,
      };
    }, [activeMeta, summary.test_start, summary.test_end]);

  const computedWeeks = useMemo(() => {
    if (!activeMeta) return [];
    return computeProductWeeks(
      activeMeta.product,
      summary.assumptions,
      weekRanges
    );
  }, [activeMeta, summary.assumptions, weekRanges]);

  const weekTotals = useMemo(() => {
    let forecast = 0;
    let stock = 0;
    let sold = 0;
    let short = 0;
    let left = 0;
    let cost = 0;
    for (let i = 0; i < computedWeeks.length; i++) {
      const wk = computedWeeks[i];
      forecast += wk.forecast;
      stock += wk.stock;
      sold += wk.sold;
      short += wk.short;
      left += wk.left;
      cost += wk.cost;
    }
    return { forecast, stock, sold, short, left, cost };
  }, [computedWeeks]);

  const hasActiveFilters =
    normalizedQuery !== '' ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  function handleClearFilters() {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
  }

  function handleSelectProduct(id: string) {
    setSelectedId(id);
    setMobileListOpen(false);
  }

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    if (value.trim() !== '') {
      setMobileListOpen(true);
    }
  }

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Top filter bar */}
      <section
        className="ledger-card p-4 flex flex-col gap-3.5"
        aria-label="Filter products"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search product ID (e.g. FOODS_1_001)"
              aria-label="Search products by ID"
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-border bg-canvas/50 text-sm text-ink placeholder:text-muted/80 focus:outline-none focus:bg-white focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors font-mono-data"
            />
            {searchQuery !== '' && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear product search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <p
              className="text-xs sm:text-sm text-muted tabular-nums whitespace-nowrap"
              aria-live="polite"
            >
              Showing{' '}
              <span className="font-semibold text-ink">
                {formatNumber(filteredMetas.length)}
              </span>{' '}
              of{' '}
              <span className="font-medium text-ink">
                {formatNumber(products.length)}
              </span>{' '}
              products
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-semibold text-accent hover:text-accent-hover underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 pt-2.5 border-t border-border">
          {/* Category pills */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:pb-0"
            role="group"
            aria-label="Filter products by category"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted mr-1 shrink-0">
              Category
            </span>
            {CATEGORY_OPTIONS.map((option) => {
              const active = categoryFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setCategoryFilter(option.value)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    active
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-ink border-border hover:border-border-strong hover:bg-subtle/60'
                  }`}
                >
                  <span>{option.label}</span>
                  <span
                    className={`font-mono-data text-[11px] tabular-nums ${
                      active ? 'text-white/85' : 'text-muted'
                    }`}
                  >
                    {formatNumber(categoryCounts[option.value])}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Status pills */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:pb-0"
            role="group"
            aria-label="Filter products by stock status"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted mr-1 shrink-0">
              Status
            </span>
            {STATUS_OPTIONS.map((option) => {
              const active = statusFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatusFilter(option.value)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    active
                      ? 'bg-ink text-white border-ink'
                      : 'bg-white text-ink border-border hover:border-border-strong hover:bg-subtle/60'
                  }`}
                >
                  <span>{option.label}</span>
                  <span
                    className={`font-mono-data text-[11px] tabular-nums ${
                      active ? 'text-white/80' : 'text-muted'
                    }`}
                  >
                    {formatNumber(statusCounts[option.value])}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Empty state when zero products match */}
      {filteredMetas.length === 0 || !activeMeta ? (
        <section className="ledger-card px-6 py-12 text-center flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-subtle flex items-center justify-center text-muted">
            <Package className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-semibold text-ink">
            No matching products
          </h2>
          <p className="text-sm text-muted max-w-sm">
            No products matched your current search or filters. Clear them to
            browse all {formatNumber(products.length)} products.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-accent hover:bg-accent-hover text-white px-4 py-2 text-sm font-semibold transition-colors cursor-pointer"
          >
            Clear filters
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-w-0">
          {/* Mobile compact product selector */}
          <div className="lg:hidden ledger-card overflow-hidden min-w-0">
            <button
              type="button"
              onClick={() => setMobileListOpen((open) => !open)}
              aria-expanded={mobileListOpen}
              aria-controls="mobile-product-list"
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left min-h-[52px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Selected product
                </div>
                <div className="flex items-center gap-2 mt-0.5 min-w-0">
                  <span className="font-mono-data text-sm font-bold text-ink truncate">
                    {activeMeta.product.id}
                  </span>
                  <span className="text-xs text-muted shrink-0">
                    {activeMeta.product.category}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft text-accent px-2.5 py-1.5 text-xs font-semibold shrink-0">
                <span>{mobileListOpen ? 'Hide list' : 'Browse'}</span>
                {mobileListOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </span>
            </button>

            {mobileListOpen && (
              <div
                id="mobile-product-list"
                className="border-t border-border p-2.5 max-h-[260px] overflow-y-auto flex flex-col gap-1"
                aria-label="Matching products"
              >
                {visibleMetas.map((item) => (
                  <ProductListRow
                    key={item.product.id}
                    item={item}
                    selected={item.product.id === activeMeta.product.id}
                    onSelect={handleSelectProduct}
                  />
                ))}
                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((count) => count + PAGE_SIZE)
                    }
                    className="mt-1.5 w-full rounded-xl border border-border bg-canvas/70 hover:bg-subtle px-3 py-2.5 text-xs font-semibold text-accent transition-colors cursor-pointer"
                  >
                    Show {Math.min(PAGE_SIZE, remainingCount)} more (
                    {formatNumber(remainingCount)} remaining)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Desktop scrollable left rail */}
          <aside
            className="hidden lg:flex lg:flex-col lg:col-span-4 ledger-card overflow-hidden min-w-0 lg:sticky lg:top-[84px]"
            aria-label="Product list"
          >
            <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 bg-canvas/40">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Products
              </span>
              <span className="text-xs text-muted tabular-nums">
                {formatNumber(visibleMetas.length)} of{' '}
                {formatNumber(filteredMetas.length)} shown
              </span>
            </div>
            <div className="p-2.5 max-h-[min(640px,calc(100vh-140px))] overflow-y-auto flex flex-col gap-1">
              {visibleMetas.map((item) => (
                <ProductListRow
                  key={item.product.id}
                  item={item}
                  selected={item.product.id === activeMeta.product.id}
                  onSelect={handleSelectProduct}
                />
              ))}
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  className="mt-2 w-full rounded-xl border border-border bg-canvas/70 hover:bg-subtle px-3 py-2.5 text-xs font-semibold text-accent transition-colors cursor-pointer"
                >
                  Show {Math.min(PAGE_SIZE, remainingCount)} more (
                  {formatNumber(remainingCount)} remaining)
                </button>
              )}
            </div>
          </aside>

          {/* Right detail panel */}
          <div className="lg:col-span-8 flex flex-col gap-5 min-w-0">
            {/* Header card */}
            <section className="ledger-card p-4 sm:p-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono-data text-xl sm:text-2xl font-bold text-ink tracking-tight">
                      {activeMeta.product.id}
                    </h2>
                    <span className="inline-flex items-center rounded-full bg-subtle border border-border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-muted">
                      {activeMeta.product.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-muted tabular-nums">
                    Price:{' '}
                    <span className="font-mono-data font-semibold text-ink">
                      {activeMeta.priceLabel}
                    </span>{' '}
                    per unit · Store {summary.store}
                  </p>
                </div>
                <StatusPill
                  status={activeMeta.hasShortfall ? 'short' : 'enough'}
                  units={activeMeta.totalShort}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="rounded-xl bg-canvas/80 border border-border px-3 py-2.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted truncate">
                    4-week average
                  </div>
                  <div className="mt-1 font-mono-data text-lg font-bold text-ink leading-tight">
                    {formatNumber(activeMeta.product.average, 2)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    units / week
                  </div>
                </div>

                <div className="rounded-xl bg-canvas/80 border border-border px-3 py-2.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted truncate">
                    Weekly spread (σ)
                  </div>
                  <div className="mt-1 font-mono-data text-lg font-bold text-ink leading-tight">
                    {formatNumber(activeMeta.product.sigma, 2)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    units / week
                  </div>
                </div>

                <div className="rounded-xl bg-canvas/80 border border-border px-3 py-2.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted truncate">
                    Total sold (28d)
                  </div>
                  <div className="mt-1 font-mono-data text-lg font-bold text-ink leading-tight">
                    {formatNumber(activeMeta.totalSold)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {formatNumber(activeMeta.totalStock)} stocked
                  </div>
                </div>

                <div className="rounded-xl bg-canvas/80 border border-border px-3 py-2.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted truncate">
                    Demand served
                  </div>
                  <div className="mt-1 font-mono-data text-lg font-bold text-ink leading-tight">
                    {activeMeta.totalSold > 0
                      ? formatPct(activeMeta.servedPct)
                      : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {activeMeta.totalSold > 0
                      ? activeMeta.totalShort > 0
                        ? `${formatNumber(activeMeta.totalShort)} short`
                        : 'No shortfall'
                      : 'No sales'}
                  </div>
                </div>
              </div>
            </section>

            {/* 112-day chart */}
            <section className="ledger-card p-4 sm:p-5 min-w-0">
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-base font-bold text-ink">
                  Daily sales: 84 past days &amp; 28-day backtest
                </h3>
                <p className="text-xs text-muted tabular-nums">
                  {chartRangeLabel} · Units sold per day vs model forecast
                </p>
              </div>

              {/* Compact explicit legend */}
              <div className="mt-3 mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-4 h-0.5 rounded-full bg-[#94A3B8]"
                    aria-hidden="true"
                  />
                  Past sales (84d)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-4 h-0.5 rounded-full bg-ink"
                    aria-hidden="true"
                  />
                  Actual sales (28d)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-4 h-[3px] rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  Model forecast (28d)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded-sm bg-accent-soft border border-accent/25"
                    aria-hidden="true"
                  />
                  Backtest window
                </span>
              </div>

              <div className="w-full h-[300px] min-w-0">
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart
                    data={chartData}
                    margin={{ top: 24, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="#E6E3DC"
                      strokeDasharray="3 3"
                    />
                    <ReferenceArea
                      x1={testStartIso}
                      x2={testEndIso}
                      fill="#E6F2F2"
                      fillOpacity={0.75}
                      ifOverflow="extendDomain"
                    />
                    <XAxis
                      dataKey="iso"
                      ticks={tickIsos}
                      tickFormatter={(value: string) => formatShortDate(value)}
                      tick={{ fill: '#5A6472', fontSize: 11 }}
                      axisLine={{ stroke: '#E6E3DC' }}
                      tickLine={false}
                      interval="preserveStartEnd"
                      minTickGap={24}
                    />
                    <YAxis
                      width={36}
                      allowDecimals={false}
                      tick={{ fill: '#5A6472', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      domain={[0, 'auto']}
                    />
                    <Tooltip
                      content={<ProductChartTooltip />}
                      cursor={{ stroke: '#D4D0C6', strokeWidth: 1 }}
                    />
                    <ReferenceLine
                      x={testStartIso}
                      stroke="#0F5C5C"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      label={<BacktestStartLabel />}
                    />
                    <Line
                      type="monotone"
                      dataKey="history"
                      name="Past sales"
                      stroke="#94A3B8"
                      strokeWidth={1.35}
                      dot={false}
                      activeDot={{
                        r: 3.5,
                        fill: '#94A3B8',
                        stroke: '#FFFFFF',
                        strokeWidth: 1.5,
                      }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="actual"
                      name="Actual sales"
                      stroke="#14181F"
                      strokeWidth={1.75}
                      dot={false}
                      activeDot={{
                        r: 4,
                        fill: '#14181F',
                        stroke: '#FFFFFF',
                        strokeWidth: 1.5,
                      }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecast"
                      name="Model forecast"
                      stroke="#0F5C5C"
                      strokeWidth={2.4}
                      dot={false}
                      activeDot={{
                        r: 4.5,
                        fill: '#0F5C5C',
                        stroke: '#FFFFFF',
                        strokeWidth: 1.5,
                      }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 4-week stock plan */}
            <section className="ledger-card p-4 sm:p-5 min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
                <h3 className="font-display text-base font-bold text-ink">
                  4-week stock plan
                </h3>
                <span className="text-xs text-muted tabular-nums">
                  {formatShortDate(summary.test_start)} –{' '}
                  {formatFullDate(summary.test_end)}
                </span>
              </div>

              {/* Desktop table */}
              <div className="hidden sm:block overflow-x-auto -mx-1 px-1">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                      <th className="py-2.5 pr-2">Week</th>
                      <th className="py-2.5 px-1.5 lg:px-2.5 text-right">Forecast</th>
                      <th className="py-2.5 px-1.5 lg:px-2.5 text-right">Stock</th>
                      <th className="py-2.5 px-1.5 lg:px-2.5 text-right">Sold</th>
                      <th className="py-2.5 px-1.5 lg:px-2.5 text-right">Short</th>
                      <th className="py-2.5 px-1.5 lg:px-2.5 text-right whitespace-nowrap">Left over</th>
                      <th className="py-2.5 px-1.5 lg:px-2.5 text-right whitespace-nowrap">Assumed cost</th>
                      <th className="py-2.5 pl-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border tabular-nums">
                    {computedWeeks.map((wk) => (
                      <tr
                        key={wk.week}
                        className="hover:bg-canvas/60 transition-colors"
                      >
                        <td className="py-3 pr-2 whitespace-nowrap">
                          <div className="font-semibold text-ink">
                            {wk.label}
                          </div>
                          <div className="text-xs text-muted">
                            {wk.dateRange}
                          </div>
                        </td>
                        <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-muted">
                          {formatNumber(wk.forecast, 1)}
                        </td>
                        <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data font-bold text-ink">
                          {formatNumber(wk.stock)}
                        </td>
                        <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                          {formatNumber(wk.sold)}
                        </td>
                        <td
                          className={`py-3 px-1.5 lg:px-2.5 text-right font-mono-data ${
                            wk.short > 0
                              ? 'font-semibold text-short'
                              : 'text-muted'
                          }`}
                        >
                          {formatNumber(wk.short)}
                        </td>
                        <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-muted">
                          {formatNumber(wk.left)}
                        </td>
                        <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                          {formatCurrency(wk.cost, 2)}
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <StatusPill status={wk.status} units={wk.short} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border-strong bg-canvas/70 font-semibold tabular-nums">
                      <td className="py-3 pr-2 text-ink whitespace-nowrap">
                        4-week total
                      </td>
                      <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                        {formatNumber(weekTotals.forecast, 1)}
                      </td>
                      <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                        {formatNumber(weekTotals.stock)}
                      </td>
                      <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                        {formatNumber(weekTotals.sold)}
                      </td>
                      <td
                        className={`py-3 px-1.5 lg:px-2.5 text-right font-mono-data ${
                          weekTotals.short > 0 ? 'text-short' : 'text-ink'
                        }`}
                      >
                        {formatNumber(weekTotals.short)}
                      </td>
                      <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                        {formatNumber(weekTotals.left)}
                      </td>
                      <td className="py-3 px-1.5 lg:px-2.5 text-right font-mono-data text-ink">
                        {formatCurrency(weekTotals.cost, 2)}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <StatusPill
                          status={weekTotals.short > 0 ? 'short' : 'enough'}
                          units={weekTotals.short}
                        />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Mobile stacked week cards */}
              <div className="sm:hidden flex flex-col gap-2.5">
                {computedWeeks.map((wk) => (
                  <div
                    key={wk.week}
                    className="rounded-xl border border-border bg-canvas/50 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-border">
                      <div>
                        <div className="text-sm font-semibold text-ink">
                          {wk.label}
                        </div>
                        <div className="text-xs text-muted">{wk.dateRange}</div>
                      </div>
                      <StatusPill status={wk.status} units={wk.short} />
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-x-2 gap-y-2.5 text-xs tabular-nums">
                      <div>
                        <div className="text-muted">Forecast</div>
                        <div className="mt-0.5 font-mono-data font-medium text-ink">
                          {formatNumber(wk.forecast, 1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted">Stock</div>
                        <div className="mt-0.5 font-mono-data font-bold text-ink">
                          {formatNumber(wk.stock)}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted">Sold</div>
                        <div className="mt-0.5 font-mono-data font-medium text-ink">
                          {formatNumber(wk.sold)}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted">Short</div>
                        <div
                          className={`mt-0.5 font-mono-data ${
                            wk.short > 0
                              ? 'font-semibold text-short'
                              : 'text-muted'
                          }`}
                        >
                          {formatNumber(wk.short)}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted">Left over</div>
                        <div className="mt-0.5 font-mono-data text-muted">
                          {formatNumber(wk.left)}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted">Assumed cost</div>
                        <div className="mt-0.5 font-mono-data font-semibold text-ink">
                          {formatCurrency(wk.cost, 2)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Mobile 4-week total summary card */}
                <div className="rounded-xl border border-border-strong bg-subtle/70 p-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border-strong/60">
                    <span className="text-sm font-bold text-ink">
                      4-week total
                    </span>
                    <StatusPill
                      status={weekTotals.short > 0 ? 'short' : 'enough'}
                      units={weekTotals.short}
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-x-2 gap-y-2.5 text-xs tabular-nums">
                    <div>
                      <div className="text-muted">Forecast</div>
                      <div className="mt-0.5 font-mono-data font-semibold text-ink">
                        {formatNumber(weekTotals.forecast, 1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Stock</div>
                      <div className="mt-0.5 font-mono-data font-bold text-ink">
                        {formatNumber(weekTotals.stock)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Sold</div>
                      <div className="mt-0.5 font-mono-data font-semibold text-ink">
                        {formatNumber(weekTotals.sold)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Short</div>
                      <div
                        className={`mt-0.5 font-mono-data font-semibold ${
                          weekTotals.short > 0 ? 'text-short' : 'text-ink'
                        }`}
                      >
                        {formatNumber(weekTotals.short)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Left over</div>
                      <div className="mt-0.5 font-mono-data font-semibold text-ink">
                        {formatNumber(weekTotals.left)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Assumed cost</div>
                      <div className="mt-0.5 font-mono-data font-bold text-ink">
                        {formatCurrency(weekTotals.cost, 2)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-3.5 text-xs text-muted leading-relaxed">
                Stock plan uses Model + safety stock (z ={' '}
                {summary.assumptions.z.toFixed(2)}, assumed{' '}
                {Math.round(summary.assumptions.margin * 100)}% margin and{' '}
                {formatHoldingPct(summary.assumptions.weekly_holding)} weekly
                holding cost). Backtest: {formatShortDate(summary.test_start)}{' '}
                to {formatFullDate(summary.test_end)}.
              </p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
