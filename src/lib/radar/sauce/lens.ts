// Sauce.vc lens: the fund's stated filters and the calculators used across every industry.
// Constants come from the Sauce research documents supplied by the user (thesis, extension, shortlist rationale).
// Pure functions only, so they are testable and nothing here is estimated.

export const SAUCE_MANDATE = {
  firm: 'Sauce.vc',
  firstChequeCr: [4, 5] as [number, number],
  valuationCapCr: 100,
  revenueBarCr: 500,
  horizonYears: [6, 8] as [number, number],
  brandGrossMarginMin: 50, // %, manufacturers earn 8-10%
  paybackMaxMonths: 12,
  scope: 'Consumer brands, India-first',
  publicFocus: ['Food and beverage', 'Personal care', 'Apparel and lifestyle', 'Pet care'],
};

/** Weighted screening criteria from the shortlist document (weights sum to 100). */
export const SCREEN_CRITERIA = [
  { key: 'A', label: 'Scope fit', weight: 15, five: 'Consumer brand for the target age and category, India-first' },
  { key: 'B', label: 'Valuation and stage fit', weight: 20, five: 'Pre-seed or seed, well under Rs 100 cr, sized for Rs 4-5 cr cheques' },
  { key: 'C', label: 'Brand and differentiation', weight: 15, five: 'Own design, culture or IP a customer can remember' },
  { key: 'D', label: 'Repeat and range depth', weight: 15, five: 'Kits, refills, subscriptions or range depth that bring buyers back' },
  { key: 'E', label: 'Evidence quality', weight: 15, five: 'Audited or filed revenue; 1 means only a funding announcement' },
  { key: 'F', label: 'Path to Rs 500 cr revenue', weight: 20, five: 'Large addressable segment and visible scaling evidence' },
] as const;
export type CriterionKey = (typeof SCREEN_CRITERIA)[number]['key'];

export function defaultWeights(): Record<CriterionKey, number> {
  return Object.fromEntries(SCREEN_CRITERIA.map((c) => [c.key, c.weight])) as Record<CriterionKey, number>;
}

/** Total on a 0-100 scale: sum(score x weight) / (5 x sum of weights) x 100. Returns 0 when all weights are 0. */
export function weightedScore(scores: Record<CriterionKey, number>, weights: Record<CriterionKey, number>): number {
  const wsum = SCREEN_CRITERIA.reduce((a, c) => a + Math.max(0, weights[c.key] ?? 0), 0);
  if (wsum <= 0) return 0;
  const raw = SCREEN_CRITERIA.reduce((a, c) => a + (scores[c.key] ?? 0) * Math.max(0, weights[c.key] ?? 0), 0);
  return Math.round((raw / (5 * wsum)) * 1000) / 10;
}

/* ---------------------------- PLAY scorecard ---------------------------- */

export const PLAY_TESTS = [
  { key: 'hero', label: 'Hero product', question: 'One product with its own design?', evidence: 'Product pages, design files, BIS licence', zero: 'None', one: 'Early, or range in progress', two: 'Proven hero SKU, own moulds' },
  { key: 'outcome', label: 'Learning outcome', question: 'Can a customer say what it does for them?', evidence: 'Packaging claims, customer calls', zero: 'None', one: 'Stated, untested', two: 'Clear and evidenced' },
  { key: 'ip', label: 'Owned IP', question: 'Own character, formula or cultural IP?', evidence: 'Trademarks, design and character files', zero: 'None', one: 'Brand name or design only', two: 'Owned character or IP' },
  { key: 'repeat', label: 'Repeat system', question: 'What brings buyers back?', evidence: 'Cohort table from site and marketplaces', zero: 'Nothing', one: 'Planned or early (bundles, kits)', two: 'Cohorts show 2+ orders in 24 months' },
  { key: 'traction', label: 'Traction evidence', question: 'How good is the revenue proof?', evidence: 'GST and MCA filings', zero: 'None disclosed', one: 'Stated run rate or channel mix', two: 'Filed or audited revenue' },
  { key: 'valuation', label: 'Valuation under cap', question: 'Can Sauce still get a real stake?', evidence: 'MCA, cap table', zero: 'Above cap, or unclear', one: 'Likely under (inferred)', two: 'Confirmed on filings' },
] as const;
export type PlayKey = (typeof PLAY_TESTS)[number]['key'];
export type PlayScores = Partial<Record<PlayKey, 0 | 1 | 2>>;

export interface PlayGates {
  marginAndPayback?: boolean; // gross margin above 50% and payback inside 12 months
  mostlyIndia?: boolean; // most revenue from India
}
export type PlayVerdict = 'advance' | 'diligence' | 'watchlist' | 'incomplete';

export function playResult(scores: PlayScores, gates: PlayGates): {
  total: number;
  scored: number;
  verdict: PlayVerdict;
  gatesPassed: boolean | null;
  note: string;
} {
  const scored = PLAY_TESTS.filter((t) => scores[t.key] !== undefined).length;
  const total = PLAY_TESTS.reduce((a, t) => a + (scores[t.key] ?? 0), 0);
  const gatesKnown = gates.marginAndPayback !== undefined && gates.mostlyIndia !== undefined;
  const gatesPassed = gatesKnown ? !!(gates.marginAndPayback && gates.mostlyIndia) : null;
  if (scored < PLAY_TESTS.length) {
    return { total, scored, verdict: 'incomplete', gatesPassed, note: `${PLAY_TESTS.length - scored} of 6 tests not yet scored.` };
  }
  if (gatesPassed === false) {
    return { total, scored, verdict: 'watchlist', gatesPassed, note: 'A gate failed: margin and payback, or India share. Score cannot override a failed gate.' };
  }
  if (total >= 9) {
    return gatesPassed === null
      ? { total, scored, verdict: 'diligence', gatesPassed, note: 'Score qualifies for term-sheet diligence, but the two gates are not answered yet.' }
      : { total, scored, verdict: 'advance', gatesPassed, note: 'Advance to term-sheet diligence.' };
  }
  if (total >= 6) return { total, scored, verdict: 'diligence', gatesPassed, note: 'Diligence with a verification plan.' };
  return { total, scored, verdict: 'watchlist', gatesPassed, note: 'Watchlist.' };
}

/* ------------------------------ Kill criteria ------------------------------ */

export interface KillInputs {
  recallPct?: number; // unprompted brand recall among repeat buyers
  ordersPerCustomer12m?: number;
  paybackMonths?: number;
  grossMarginPct?: number;
  mostlyTrading?: boolean;
  valuationCr?: number;
  repeatProven?: boolean;
}
export interface KillFlag { id: number; label: string; state: 'tripped' | 'clear' | 'unknown'; detail: string }

export function killFlags(i: KillInputs): KillFlag[] {
  const f = (id: number, label: string, tripped: boolean | undefined, detail: string): KillFlag => ({
    id, label, state: tripped === undefined ? 'unknown' : tripped ? 'tripped' : 'clear', detail,
  });
  return [
    f(1, 'Unprompted recall below 20% among repeat buyers', i.recallPct === undefined ? undefined : i.recallPct < 20, i.recallPct === undefined ? 'Needs about 100 customer conversations' : `${i.recallPct}% recall`),
    f(2, 'Fewer than 1.5 orders per customer in 12 months', i.ordersPerCustomer12m === undefined ? undefined : i.ordersPerCustomer12m < 1.5, i.ordersPerCustomer12m === undefined ? 'Needs cohort data' : `${i.ordersPerCustomer12m} orders`),
    f(3, 'Payback beyond 18 months, or gross margin below 45%',
      i.paybackMonths === undefined && i.grossMarginPct === undefined ? undefined : (i.paybackMonths ?? 0) > 18 || (i.grossMarginPct ?? 100) < 45,
      i.paybackMonths === undefined && i.grossMarginPct === undefined ? 'Needs channel P&L' : `payback ${i.paybackMonths ?? '?'} mo, margin ${i.grossMarginPct ?? '?'}%`),
    f(4, 'Revenue mix is mostly a trading business', i.mostlyTrading, i.mostlyTrading === undefined ? 'Needs revenue by own brand vs resale' : i.mostlyTrading ? 'Mostly trading' : 'Mostly own brand'),
    f(5, 'Valuation above Rs 100 cr without proof of repeat',
      i.valuationCr === undefined ? undefined : i.valuationCr > SAUCE_MANDATE.valuationCapCr && !i.repeatProven,
      i.valuationCr === undefined ? 'Needs MCA filing or cap table' : `Rs ${i.valuationCr} cr, repeat ${i.repeatProven ? 'proven' : 'not proven'}`),
  ];
}

/* ------------------------------ Calculators ------------------------------ */

/** Share of an end-year market a brand needs to reach a revenue target. Percent. */
export function shareNeededPct(targetRevenueCr: number, marketCr: number): number {
  return marketCr > 0 ? Math.round((targetRevenueCr / marketCr) * 10000) / 100 : 0;
}
export function projectMarketCr(baseCr: number, growthPct: number, years: number): number {
  return Math.round(baseCr * Math.pow(1 + growthPct / 100, years));
}
/** Annual growth needed to go from current revenue to a target in N years. Percent. */
export function requiredCagrPct(currentCr: number, targetCr: number, years: number): number {
  if (currentCr <= 0 || years <= 0 || targetCr <= currentCr) return 0;
  return Math.round((Math.pow(targetCr / currentCr, 1 / years) - 1) * 1000) / 10;
}
/** LTV:CAC = AOV x contribution margin x orders per customer / CAC. */
export function ltvToCac(aov: number, contributionPct: number, orders: number, cac: number): number {
  return cac > 0 ? Math.round(((aov * (contributionPct / 100) * orders) / cac) * 100) / 100 : 0;
}

export interface ReturnsInput {
  chequeCr: number;
  postMoneyCr: number;
  dilutionPct: number; // total dilution from later rounds before exit
  exitRevenueCr: number;
  exitMultiple: number; // EV / sales
}
export function returnsModel(i: ReturnsInput) {
  const entryPct = i.postMoneyCr > 0 ? (i.chequeCr / i.postMoneyCr) * 100 : 0;
  const exitPct = entryPct * (1 - i.dilutionPct / 100);
  const exitValueCr = i.exitRevenueCr * i.exitMultiple;
  const proceedsCr = (exitPct / 100) * exitValueCr;
  const moic = i.chequeCr > 0 ? proceedsCr / i.chequeCr : 0;
  const r = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
  return { entryPct: r(entryPct, 2), exitPct: r(exitPct, 2), exitValueCr: r(exitValueCr), proceedsCr: r(proceedsCr), moic: r(moic) };
}
