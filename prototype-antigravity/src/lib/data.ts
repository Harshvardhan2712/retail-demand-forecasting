export type RuleKey = 'model_safety' | 'average_safety' | 'average_no_safety';

export type CategoryFilter = 'ALL' | 'FOODS' | 'HOBBIES' | 'HOUSEHOLD';

export interface RuleMetrics {
  cost: number;
  lost_units: number;
  left_units: number;
  demand_served_pct: number;
}

export interface Assumptions {
  margin: number;
  weekly_holding: number;
  z: number;
}

export interface SummaryData {
  store: string;
  products: number;
  test_start: string;
  test_end: string;
  mae: number;
  rmse: number;
  assumptions: Assumptions;
  rules: Record<RuleKey, RuleMetrics>;
  store_daily: {
    dates: string[];
    actual: number[];
    forecast: number[];
  };
}

export interface ProductWeek {
  forecast: number;
  stock: number;
  sold: number;
  price: number;
}

export interface ProductData {
  id: string;
  category: 'FOODS' | 'HOBBIES' | 'HOUSEHOLD';
  history: number[];
  actual: number[];
  forecast: number[];
  sigma: number;
  average: number;
  weeks: ProductWeek[];
}

export interface ProductWeekComputed {
  week: number;
  label: string;
  dateRange: string;
  forecast: number;
  stock: number;
  sold: number;
  price: number;
  short: number;
  left: number;
  cost: number;
  status: 'short' | 'enough';
}

export interface RuleMeta {
  key: RuleKey;
  label: string;
  shortLabel: string;
  usesModel: boolean;
  usesSafety: boolean;
  color: string;
  description: string;
}

export const RULE_META: Record<RuleKey, RuleMeta> = {
  model_safety: {
    key: 'model_safety',
    label: 'Model + safety stock',
    shortLabel: 'Model + safety',
    usesModel: true,
    usesSafety: true,
    color: '#0F5C5C',
    description: 'Uses weekly forecast from the model plus safety buffer (z × σ).',
  },
  average_safety: {
    key: 'average_safety',
    label: 'Average + safety stock',
    shortLabel: 'Average + safety',
    usesModel: false,
    usesSafety: true,
    color: '#64748B',
    description: 'Uses recent 4-week average demand plus the same safety buffer (z × σ).',
  },
  average_no_safety: {
    key: 'average_no_safety',
    label: 'Average, no safety stock',
    shortLabel: 'Average, no safety',
    usesModel: false,
    usesSafety: false,
    color: '#CBD5E1',
    description: 'Uses recent 4-week average demand with z fixed at 0 (no buffer).',
  },
};

export const RULE_ORDER: RuleKey[] = [
  'model_safety',
  'average_safety',
  'average_no_safety',
];

/**
 * Matches Python / pandas round-half-to-even (banker's rounding).
 * Crucial because many 4-week averages end in .50 (e.g. 2.5, 4.5, 5.5).
 */
export function roundHalfToEven(value: number): number {
  const abs = Math.abs(value);
  const floor = Math.floor(abs);
  const frac = abs - floor;
  const eps = 1e-12;
  let rounded: number;
  if (frac > 0.5 + eps) {
    rounded = floor + 1;
  } else if (frac < 0.5 - eps) {
    rounded = floor;
  } else {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  }
  const result = value < 0 ? -rounded : rounded;
  return result === 0 ? 0 : result;
}

export function parseIsoDateUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysUtc(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortDate(input: string | Date): string {
  const date = typeof input === 'string' ? parseIsoDateUtc(input) : input;
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

export function formatFullDate(input: string | Date): string {
  const date = typeof input === 'string' ? parseIsoDateUtc(input) : input;
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function getTestWeekRanges(testStartIso: string): string[] {
  const start = parseIsoDateUtc(testStartIso);
  return [0, 1, 2, 3].map((idx) => {
    const wStart = addDaysUtc(start, idx * 7);
    const wEnd = addDaysUtc(wStart, 6);
    return `${formatShortDate(wStart)} – ${formatShortDate(wEnd)}`;
  });
}

export function computeRuleTotals(
  products: ProductData[],
  assumptions: Assumptions
): Record<RuleKey, RuleMetrics> {
  const { margin, weekly_holding, z } = assumptions;

  const accum: Record<RuleKey, { cost: number; lost: number; left: number }> = {
    model_safety: { cost: 0, lost: 0, left: 0 },
    average_safety: { cost: 0, lost: 0, left: 0 },
    average_no_safety: { cost: 0, lost: 0, left: 0 },
  };

  let totalSold = 0;

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const avg = p.average;
    const sigma = p.sigma;
    const avgSafetyStock = roundHalfToEven(avg + z * sigma);
    // "Average, no safety stock" MUST always use z = 0 regardless of the z slider.
    const avgNoSafetyStock = roundHalfToEven(avg);

    const weeks = p.weeks;
    for (let w = 0; w < weeks.length; w++) {
      const wk = weeks[w];
      const sold = wk.sold;
      const price = wk.price;
      const shortUnitCost = price * margin;
      const leftUnitCost = price * weekly_holding;
      totalSold += sold;

      // model_safety
      const modelStock = roundHalfToEven(wk.forecast + z * sigma);
      const mShort = sold > modelStock ? sold - modelStock : 0;
      const mLeft = modelStock > sold ? modelStock - sold : 0;
      accum.model_safety.lost += mShort;
      accum.model_safety.left += mLeft;
      accum.model_safety.cost += mShort * shortUnitCost + mLeft * leftUnitCost;

      // average_safety
      const aShort = sold > avgSafetyStock ? sold - avgSafetyStock : 0;
      const aLeft = avgSafetyStock > sold ? avgSafetyStock - sold : 0;
      accum.average_safety.lost += aShort;
      accum.average_safety.left += aLeft;
      accum.average_safety.cost += aShort * shortUnitCost + aLeft * leftUnitCost;

      // average_no_safety (always z = 0)
      const nShort = sold > avgNoSafetyStock ? sold - avgNoSafetyStock : 0;
      const nLeft = avgNoSafetyStock > sold ? avgNoSafetyStock - sold : 0;
      accum.average_no_safety.lost += nShort;
      accum.average_no_safety.left += nLeft;
      accum.average_no_safety.cost += nShort * shortUnitCost + nLeft * leftUnitCost;
    }
  }

  const finalize = (bucket: { cost: number; lost: number; left: number }): RuleMetrics => ({
    cost: Math.round(bucket.cost * 10) / 10,
    lost_units: bucket.lost,
    left_units: bucket.left,
    demand_served_pct:
      totalSold > 0 ? Math.round(((totalSold - bucket.lost) / totalSold) * 1000) / 10 : 0,
  });

  return {
    model_safety: finalize(accum.model_safety),
    average_safety: finalize(accum.average_safety),
    average_no_safety: finalize(accum.average_no_safety),
  };
}

export function computeProductWeeks(
  product: ProductData,
  assumptions: Assumptions,
  weekRanges: string[]
): ProductWeekComputed[] {
  return product.weeks.map((wk, idx) => {
    const short = Math.max(0, wk.sold - wk.stock);
    const left = Math.max(0, wk.stock - wk.sold);
    const cost = short * wk.price * assumptions.margin + left * wk.price * assumptions.weekly_holding;
    return {
      week: idx + 1,
      label: `Week ${idx + 1}`,
      dateRange: weekRanges[idx] ?? `Week ${idx + 1}`,
      forecast: wk.forecast,
      stock: wk.stock,
      sold: wk.sold,
      price: wk.price,
      short,
      left,
      cost,
      status: short > 0 ? 'short' : 'enough',
    };
  });
}

export function formatCurrency(value: number, decimals = 0): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function computeTotalSold(products: ProductData[]): number {
  let sum = 0;
  for (let i = 0; i < products.length; i++) {
    const weeks = products[i].weeks;
    for (let w = 0; w < weeks.length; w++) {
      sum += weeks[w].sold;
    }
  }
  return sum;
}
