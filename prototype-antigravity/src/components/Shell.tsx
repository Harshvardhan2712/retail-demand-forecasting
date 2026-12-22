import type { KeyboardEvent, ReactNode } from 'react';
import {
  BarChart3,
  Info,
  LayoutDashboard,
  Package,
  SlidersHorizontal,
} from 'lucide-react';
import {
  formatFullDate,
  formatNumber,
  formatPct,
  formatShortDate,
  parseIsoDateUtc,
  type SummaryData,
} from '../lib/data';

export type TabKey = 'overview' | 'planner' | 'whatif';

interface TabItem {
  key: TabKey;
  label: string;
  Icon: typeof LayoutDashboard;
}

const TABS: TabItem[] = [
  { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { key: 'planner', label: 'Product planner', Icon: Package },
  { key: 'whatif', label: 'What-if', Icon: SlidersHorizontal },
];

function formatPercentCompact(ratio: number): string {
  const pct = ratio * 100;
  const decimals = Math.abs(pct - Math.round(pct)) < 1e-6 ? 0 : 1;
  return formatPct(pct, decimals);
}

function formatBacktestRange(testStart: string, testEnd: string): string {
  const sameYear =
    parseIsoDateUtc(testStart).getUTCFullYear() ===
    parseIsoDateUtc(testEnd).getUTCFullYear();
  const startLabel = sameYear
    ? formatShortDate(testStart)
    : formatFullDate(testStart);
  return `${startLabel} to ${formatFullDate(testEnd)}`;
}

export function Shell({
  activeTab,
  onTabChange,
  summary,
  children,
}: {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  summary: SummaryData;
  children: ReactNode;
}) {
  const backtestRange = formatBacktestRange(summary.test_start, summary.test_end);
  const assumptionSummary = `${formatPercentCompact(summary.assumptions.margin)} margin · ${formatPercentCompact(summary.assumptions.weekly_holding)} holding · z = ${summary.assumptions.z.toFixed(2)}`;
  const activeTabMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];

  const handleTabKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const currentIndex = TABS.findIndex((t) => t.key === activeTab);
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onTabChange(TABS[(currentIndex + 1) % TABS.length].key);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onTabChange(TABS[(currentIndex - 1 + TABS.length) % TABS.length].key);
    } else if (event.key === 'Home') {
      event.preventDefault();
      onTabChange(TABS[0].key);
    } else if (event.key === 'End') {
      event.preventDefault();
      onTabChange(TABS[TABS.length - 1].key);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-border">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-14 sm:h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-[10px] bg-accent text-white flex items-center justify-center shrink-0 shadow-xs"
                aria-hidden="true"
              >
                <BarChart3 className="w-[18px] h-[18px]" strokeWidth={2.1} />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-[15px] sm:text-[16px] font-bold tracking-tight text-ink leading-tight truncate">
                  {summary.store} Demand &amp; Stock
                </h1>
                <p className="text-[12px] text-muted leading-tight mt-0.5 truncate">
                  Store {summary.store} · {formatNumber(summary.products)} products
                </p>
              </div>
            </div>

            <nav
              className="hidden md:flex items-center gap-1 rounded-[10px] border border-border bg-subtle/80 p-1 shrink-0"
              role="tablist"
              aria-label="Dashboard sections"
              onKeyDown={handleTabKeyDown}
            >
              {TABS.map(({ key, label, Icon }) => {
                const isActive = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => onTabChange(key)}
                    className={`inline-flex items-center gap-1.5 rounded-[7px] px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      isActive
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-muted hover:text-ink hover:bg-white/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <nav
            className="md:hidden pb-2.5"
            role="tablist"
            aria-label="Dashboard sections"
            onKeyDown={handleTabKeyDown}
          >
            <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-border bg-subtle/80 p-1">
              {TABS.map(({ key, label }) => {
                const isActive = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => onTabChange(key)}
                    className={`rounded-[7px] px-1.5 py-1.5 text-[12px] font-medium text-center transition-colors cursor-pointer whitespace-nowrap truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      isActive
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-muted hover:text-ink hover:bg-white/70'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </header>

      <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-white/85 px-3 sm:px-3.5 py-2 text-[12px] sm:text-[13px] text-muted">
          <div className="flex items-center gap-2 min-w-0">
            <Info
              className="w-3.5 h-3.5 text-accent shrink-0"
              aria-hidden="true"
            />
            <span className="leading-snug">
              <span className="font-medium text-ink">
                28-day backtest ({backtestRange})
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-medium text-ink">Costs are assumed</span>
            </span>
          </div>
          <span className="inline-flex items-center rounded-full border border-border bg-subtle/80 px-2.5 py-0.5 text-[11px] sm:text-[12px] font-medium text-ink font-mono-data whitespace-nowrap">
            {assumptionSummary}
          </span>
        </div>
      </div>

      <main
        role="tabpanel"
        aria-label={activeTabMeta.label}
        className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 min-w-0"
      >
        {children}
      </main>

      <footer className="mt-auto border-t border-border bg-white/60">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-4 text-[12px] text-muted leading-relaxed">
          Store {summary.store} · {formatNumber(summary.products)} products ·
          28-day backtest ({backtestRange}) · Costs are assumed (not from sales
          data) · Rounded with round-half-to-even.
        </div>
      </footer>
    </div>
  );
}
