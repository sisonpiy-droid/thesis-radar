// Sauce x Toys: Final Investment Call, 64->5 Funnel, Probability-Weighted MOIC & Five 100-Day Pass Bars (Dec 2026).

export const V3_RANKING = [
  { name: 'Kalakaram', centre: 92, low: 82, high: 96, call: 'Slightly Funded Lead #1 (PLAY 15/20)', why: 'Rs 60L raised (ST S3 @ Rs 10 cr); Rs 5 cr+ FY25 (+38%, profitable), 80% offline (45% Hamleys), 0 Meta ads, 23.4% D2C OOS. Gate: Hamleys SOR/AR <60d & BIS.' },
  { name: 'FundooLabs', centre: 88, low: 76, high: 93, call: 'Slightly Funded Lead #2 (PLAY 14/20)', why: 'Rs 66L raised (ST S4); #29 Amazon 1L PVA glue refill (4.3★), 100% Amz <Rs 1K, 78% full MRP, 0 ads, BIS 7300113797. Gate: FY25–26 P&L & fix 23% slime leaks.' },
  { name: 'STEMPlay Labs', centre: 80, low: 64, high: 88, call: 'Unfunded Pick #3 (PLAY 13* est.)', why: 'Rs 0 VC; Aditi Prasad (Indian Girls Code), patent-pending WonderBriks™ & 26 Oct 2026 Funskool national deal. Gate: 6m Funskool sell-through.' },
  { name: 'CocoMoco Kids', centre: 77, low: 62, high: 84, call: 'Unfunded Pick #4 (PLAY 12* est.)', why: 'Rs 0 VC; 14-yr organic brand, BIS 8100108899, 600+/mo @ Rs 264 (~Rs 1.6L/mo) in 0%-fee gift spot. Gate: post-FY20 filings & 2nd-box repeat.' },
  { name: 'Nesta Toys', centre: 65, low: 52, high: 74, call: 'Unfunded #5 · Provisional (PLAY 9/20)', why: 'Rs 0 VC; only unfunded pick with filed Rs 1–10 cr FY25 rev (+326%), but wood stalled + fidget pivot + 378% debt. Explicit swap rule: any unfunded >=12/20.' },
];
export const V3_RANKING_NOTE =
  "Strict 3+2 lane architecture inside Sauce Seed (<=Rs 2.5 cr raised): 2 Slightly Funded leads + 3 Unfunded options. Ranked Funded Bench (funded lane full): Gubbachhi (PLAY 13/20, Rs 2.0 cr, 4.7★, 0/3 QC) & Clapstore Toys (PLAY 11/20, Rs 1 cr ST S4, 26% 1–2★ switch). Contrast Case: Panda's Box (PLAY 12/20, Rs 8.77 cr, 12–15% repeat — re-enter only >25%).";
export const V3_WEIGHTS = [
  { label: 'Product & QA (<10% 1–2★)', w: 20 }, { label: 'Learning & Price (<Rs 1K)', w: 20 }, { label: 'Repeat / Depletion', w: 20 },
  { label: 'Owned IP & Defensibility', w: 15 }, { label: 'Offline / Organic Pull', w: 15 }, { label: 'Mandate & Entry Cap', w: 10 },
];

export const V3_GATES = {
  proceed: [
    '90-day same-brand repeat >=1.5x from raw founder order cohorts (>=2.0x over 24m)',
    'Offline / Hamleys debtor days <60 days (clean outright mix, not heavy SOR)',
    'Post-money entry valuation <=Rs 80 cr (target Rs 40–60 cr for Rs 5 cr cheque)',
    'Top-SKU 1–2★ defect share <10% over 12 months (verified induction-seal / QA fix)',
    'Net CM2 >10% by channel after 28–32% quick-commerce take & >55% gross margin',
    'Verified BIS CM/L licence across all active SKUs & KiwiCo <=Rs 100 cr equity cap',
  ],
  kill: [
    '90-day repeat below 1.3x (restrict strictly to offline depleting crafts only)',
    'Offline / Hamleys receivables exceed 90 days (re-rank slate to FundooLabs / Bench)',
    'Entry valuation >=Rs 120 cr post-money (expected MOIC drops to 2.40x -> Walk away)',
    'Top-SKU 1–2★ failure share >16% without verified packaging/hardware fix',
    'Unprofitable paid channel CM2 (<10% post-ads) or FirstCry >20% revenue dependency',
    'Any BIS / Country-of-Origin non-compliance or undisclosed >Rs 2.5 cr Seed round',
  ],
  note: "Five 100-day pre-cheque tests map directly to quantitative pass bars and explicit fallback actions before wiring Sauce VC's Rs 4–5 cr Seed cheque.",
};

export const V3_PLAY_GATES = [
  { k: 'P', name: 'Product & QA', rule: 'Own design/moulds, 5% GST non-electric, <500g flat-pack, <10% 1–2★ defects, clean BIS CM/L' },
  { k: 'L', name: 'Learning outcome', rule: 'Screen-free skill outcome parents pay Rs 399–999 for (54% of learning Rs)' },
  { k: 'A', name: 'Authentic IP', rule: 'Zero-royalty Indian cultural IP or patented format; <15% discount & zero/low paid ad burn' },
  { k: 'Y', name: 'Yearly repeat', rule: '>=1.5x 90-day / >=2.0x 24-month orders via depleting craft/slime refills or age ladders' },
];

export const V3_SCENARIOS = [
  { outcome: 'Write-off (<Rs 15 cr)', chance: 35, equity: '0 cr', proceeds: 0, multiple: 0, why: 'Repeat or cash cycle fails; nothing returned' },
  { outcome: 'Acqui-hire (Rs 60 cr x 1x)', chance: 25, equity: '60 cr', proceeds: 3.0, multiple: 0.6, why: '5.0% diluted exit stake' },
  { outcome: 'Mid exit (Rs 300 cr x 1.5x)', chance: 22, equity: '450 cr', proceeds: 22.5, multiple: 4.5, why: 'Domestic strategic sale at 1.5x' },
  { outcome: 'Breakout (Rs 1,000 cr x 1.75x)', chance: 14, equity: '1,750 cr', proceeds: 87.5, multiple: 17.5, why: '15–20x breakout (47–53% 7Y IRR)' },
  { outcome: 'Category leader (Rs 1,500 cr x 2x)', chance: 4, equity: '3,000 cr', proceeds: 150.0, multiple: 30.0, why: '2.0x M&D ceiling + exports' },
];
export const V3_ENTRY_SENSITIVITY = [
  { postCr: 40, multiple: 7.19 },
  { postCr: 60, multiple: 4.79 },
  { postCr: 80, multiple: 3.59 },
  { postCr: 120, multiple: 2.40 },
];
export const V3_RETURNS_NOTE =
  'Rs 5 cr Seed cheque at Rs 60 cr post-money (8.33% -> 5.00% exit stake after 40% dilution under KiwiCo <=Rs 100 cr total equity cap). Expected MOIC = 4.79x; Rs 1,000 cr breakout = 15–20x (17.5x base). Sep–Jan peak inventory (Rs 63.5 cr @ Rs 200 cr scale) is financed via bank CC/TReDS at 1.45% of revenue (0% dilution); over-raising Rs 320 cr equity halves MOIC to 8–10x.';

export const V3_MARKET = {
  rows: [
    { driver: '2026 Base Market (Rs cr)', cons: '18,900', base: '18,900', aggr: '18,900' },
    { driver: 'Annual Growth (2026–2034)', cons: '4.2%', base: '9.53%', aggr: '12.5%' },
    { driver: '2034 Total Retail Market (Rs cr)', cons: '26,226', base: '39,150', aggr: '48,493' },
    { driver: '2034 Learning-Led Retail (27.4%)', cons: '7,173', base: '10,709', aggr: '13,265' },
    { driver: 'Reachable Learning SAM (Brand Net)', cons: '3,398', base: '5,074', aggr: '6,285' },
    { driver: 'Urban India-1 Net Learning SAM (2026)', cons: '961', base: '1,363', aggr: '1,934' },
    { driver: 'Share Needed for Rs 1,000 cr (Total)', cons: '3.81%', base: '2.55%', aggr: '2.06%' },
    { driver: 'Share Needed of Reachable SAM', cons: '29.4%', base: '19.7%', aggr: '15.9%' },
  ],
  note: 'Top-down vendor estimates (Rs 18,973–25,636 cr @ Rs 92.55/$) independently converge within -0.21% of bottom-up Urban India-1 household math (30M HHs -> Rs 1,363 cr net learning SAM today, tripling to Rs 5,074 cr by 2034).',
};

export const V3_CORRECTIONS = [
  { was: 'Unified FX Standard', now: 'All USD/CAD/HKD figures anchored to RBI/FBIL US$1 = Rs 92.55 (8 Dec 2026).' },
  { was: 'BIS QCO & In-House Labs', now: 'Mandatory BIS QCO since Jan 2021; Jun 2026 S.O. 3417(E) renews Scheme-II for Indian firms; BIS abolished in-house labs (Dec 2025) & cut startup MMF to Rs 19.6K.' },
  { was: 'China vs. India Landed Cost', now: 'Spec-normalized per 100 pcs & boxed kit: Indian BIS makers win 6 of 6 categories (-23.4% to -67.6%; still -20% to -66% post-Feb 2026 SWS cut).' },
  { was: 'Forensic OEM Disqualifications', now: 'Cut Mirada (Strings Mktg Rs 38 cr OEM), Zephyr (43-yr OEM), Curious Cub (Sonalika family), Playbox (BMJ Jaipuria), Little Berry (active Delhi OEM) & Indic Bricks (inactive).' },
  { was: 'FundooLabs Statutory Check', now: 'Tofler -6.49% proved identical blurred UI placeholder across 3 unrelated unfiled firms; SailThru = Aman Gupta ST S4 deal; audited FY25–26 P&L gated Week 1.' },
  { was: 'Exit Multiples & Equity Cap', now: 'Pure-play exits cap at 1.5–2.0x sales (M&D 1.94x on $489M, Mattel 1.15x, Spin Master 0.89x, FirstCry 0.88x); KiwiCo <=Rs 100 cr equity cap + 1.45% TReDS preserves 4.79x / 17.5x MOIC.' },
];
export const V3_NOTE =
  "Final Investment Committee Call (December 2026): strictly inside Sauce VC's Seed mandate (<Rs 100 cr entry valuation, Rs 4–5 cr cheque, <=Rs 2.5 cr raised), organized into 2 Slightly Funded leads and 3 Unfunded early options.";

// 64 -> 5 Rule-Based Forensic Screening Funnel
export const FUNNEL = [
  { stage: '1 · Mandate & Funding Cap', in: 64, out: 47, rule: 'India-first physical toy brand, ages 0–12, <=Rs 2.5 cr raised & <Rs 100 cr val', cut: 'Walled off >Rs 2.5 cr peers (Smartivity, LiLLBUD, Wippi, Imagimake, Skillmatics, PlayShifu), rentals, pure wood & resellers' },
  { stage: '2 · Forensic MCA & OEM Audit', in: 17, out: 6, rule: 'Verify real startup Cap Table, OEM labels & active operations', cut: 'Mirada Creatives (Strings Mktg OEM), Zephyr (43-yr OEM), Curious Cub (Sonalika), Playbox (Jaipuria), Little Berry (OEM) & Indic Bricks (inactive)' },
  { stage: '3 · Negative Thesis & Bench Split', in: 11, out: 6, rule: 'Rank on PLAY (/20) into 2 Slightly Funded Leads + 3 Unfunded Options', cut: "Funded Bench (lane full): Gubbachhi (13/20), Clapstore (11/20); Contrast Case: Panda's Box (12/20, 12–15% repeat); remaining niche watch" },
  { stage: '4 · Final 3+2 First-Call Slate', in: 5, out: 0, rule: 'Subject to Five 100-Day Pre-Cheque Pass Bars', cut: 'Five kept: #1 Kalakaram (15/20), #2 FundooLabs (14/20), #3 STEMPlay Labs (13*), #4 CocoMoco Kids (12*), #5 Nesta Toys (9/20 provisional w/ swap rule)' },
];
export const SAFE_BUCKET = ['Gubbachhi (Bench #1 · 13/20)', 'Clapstore Toys (Bench #2 · 11/20)', "Panda's Box (Contrast · >25% repeat gate)", 'Smartivity (Opp Fund II)', 'Imagimake (Opp Fund II)'];

export const EVIDENCE_CLASSES = [
  { k: 'V', name: 'Verified in official filing / live audit' }, { k: 'F', name: 'Company or founder reported' }, { k: 'S', name: 'Secondary industry estimate' },
  { k: 'I', name: 'Analytical inference' }, { k: 'M', name: 'Deterministic financial / cohort model' },
];

export const METHOD_RULES = [
  'Fit first: India-first physical consumer brand, ages 0–12, <=Rs 2.5 cr raised, first cheque Rs 4–5 cr, entry valuation <=Rs 60–80 cr (hard cap <Rs 100 cr), credible path to Rs 500–1,000 cr in 6–8 years.',
  'Screen strictly in rule order: funding cap -> forensic MCA/OEM cuts -> negative thesis (wood/electronics/resellers) -> PLAY score (/20) into 2 Slightly Funded leads + 3 Unfunded options.',
  'Audit actual filings, BIS registers, FirstCry OEM labels, Meta Ad Library and live consumer ratings rather than accepting pitch-deck claims.',
  'Challenge the verdict with explicit kill criteria and five 100-day pre-cheque pass bars before committing capital.',
  'Separate verified statutory/live evidence [V] from founder disclosures [F], secondary reports [S] and deterministic models [M].',
  'Never underwrite hype exit multiples: anchor pure-play toy exits at 1.5–2.0x EV/Sales and enforce KiwiCo <=Rs 100 cr equity discipline with debt-funded Sep–Jan inventory.',
];

export function sauceMethodNotes(): string {
  return ['Sauce.vc selection method (follow it):', ...METHOD_RULES.map((r, i) => `${i + 1}. ${r}`),
    'Proceed gates: ' + V3_GATES.proceed.join('; ') + '.', 'Kill the deal if: ' + V3_GATES.kill.join('; ') + '.'].join(' ');
}
