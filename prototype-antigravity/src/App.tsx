import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, BarChart3, Loader2, RotateCw } from 'lucide-react';
import {
  computeTotalSold,
  type ProductData,
  type SummaryData,
} from './lib/data';
import { Shell, type TabKey } from './components/Shell';
import { Overview } from './components/Overview';
import { ProductPlanner } from './components/ProductPlanner';
import { WhatIf } from './components/WhatIf';

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Could not load ${url} (HTTP ${response.status}).`);
  }
  return (await response.json()) as T;
}

export default function App() {
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [products, setProducts] = useState<ProductData[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchJson<SummaryData>('./summary.json', controller.signal),
      fetchJson<ProductData[]>('./products.json', controller.signal),
    ])
      .then(([summaryData, productsData]) => {
        setSummary(summaryData);
        setProducts(productsData);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred while loading dashboard data.';
        setError(message);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [retryCount]);

  const totalSold = useMemo(
    () => (products ? computeTotalSold(products) : 0),
    [products]
  );

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (error) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4">
        <div className="ledger-card w-full max-w-md p-6 sm:p-7 text-center">
          <div
            className="mx-auto mb-4 w-11 h-11 rounded-full bg-short-soft text-short flex items-center justify-center"
            aria-hidden="true"
          >
            <AlertCircle className="w-5 h-5" />
          </div>
          <h1 className="font-display text-lg font-bold tracking-tight text-ink">
            Unable to load dashboard data
          </h1>
          <p className="mt-2 text-sm text-muted leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-[10px] bg-accent hover:bg-accent-hover text-white px-4 py-2 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      </div>
    );
  }

  if (loading || !summary || !products) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4">
        <div
          className="ledger-card w-full max-w-sm p-6 sm:p-7 text-center"
          role="status"
          aria-live="polite"
        >
          <div
            className="mx-auto mb-4 w-10 h-10 rounded-[10px] bg-accent text-white flex items-center justify-center shadow-xs"
            aria-hidden="true"
          >
            <BarChart3 className="w-5 h-5" strokeWidth={2.1} />
          </div>
          <h1 className="font-display text-base font-bold tracking-tight text-ink">
            CA_1 Demand &amp; Stock
          </h1>
          <p className="mt-2 inline-flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2
              className="w-4 h-4 animate-spin text-accent shrink-0"
              aria-hidden="true"
            />
            <span>Loading products and backtest results…</span>
          </p>
        </div>
      </div>
    );
  }

  return (
    <Shell
      activeTab={activeTab}
      onTabChange={handleTabChange}
      summary={summary}
    >
      {activeTab === 'overview' && (
        <Overview
          summary={summary}
          totalSold={totalSold}
          onNavigate={handleTabChange}
        />
      )}
      {activeTab === 'planner' && (
        <ProductPlanner products={products} summary={summary} />
      )}
      {activeTab === 'whatif' && <WhatIf products={products} summary={summary} />}
    </Shell>
  );
}
