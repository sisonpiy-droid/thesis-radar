// Sauce x Toys, Version 3 (2 Dec 2026). V3 supersedes V2, the V2 deck and the V2 Excel.
// Where this file and toysCase.ts disagree, this file wins.

export const V3_RANKING = [
  { name: 'Smartivity', centre: 76, low: 65, high: 81, call: 'Priority diligence', why: 'Strong revenue quality; entry price and export mix unknown. Rs 52.7 cr revenue (domestic about Rs 31.6 cr), profitable.' },
  { name: "Panda's Box", centre: 59, low: 53, high: 65, call: 'Priority diligence', why: 'Fast growth, but repeat, margin and CAC are unknown. First on the original priority index (74.5) and in 87% of Monte Carlo draws on those weights.' },
  { name: 'Gubbachhi', centre: 57, low: 48, high: 68, call: 'Watchlist', why: 'Little verified revenue or repeat data.' },
  { name: 'LiLLBUD', centre: 57, low: 48, high: 68, call: 'Watchlist', why: 'Little verified revenue or repeat data. Closed Rs 6 cr in June 2026, so entry is its next round.' },
  { name: 'Wippi', centre: 51, low: 43, high: 63, call: 'Watchlist', why: 'Earliest evidence base.' },
];
export const V3_RANKING_NOTE =
  'Centre uses known criteria only; the range scores unknowns at 1 and at 5. Ranges are assumption-based, not confidence intervals, and they overlap, so do not over-read the order of the lower four. Skillmatics scores 83 on paper but fails on stage, price and export mix and is excluded.';
export const V3_WEIGHTS = [
  { label: 'Revenue quality', w: 20 }, { label: 'Market', w: 20 }, { label: 'Unit economics and repeat', w: 15 },
  { label: 'Competitive advantage', w: 15 }, { label: 'Founder-market fit', w: 10 }, { label: 'Distribution', w: 10 }, { label: 'Valuation and fund fit', w: 10 },
];

export const V3_GATES = {
  proceed: [
    'Repeat: 2.0 orders per customer at blended CAC up to 228, or 2.5 at up to 285',
    'Gross margin 55%+ and contribution before marketing 35%+ on owned channels',
    '30%+ of buyers cite the learning outcome as the reason they bought',
    'Registered design and 40%+ organic new customers',
    'Entry at or below Rs 60 cr post-money for a Rs 5 cr cheque',
    'BIS licence in place for every SKU',
  ],
  kill: [
    'Repeat below 1.5 orders per customer',
    'Contribution before marketing below 30%',
    'Blended CAC above 330 at 2.0 orders',
    'Entry above Rs 90 cr post-money (expected multiple 1.4x)',
    'Domestic revenue stalls while exports carry growth',
    'BIS or safety non-compliance on any SKU',
  ],
  note: 'Gates are our rules, not verified industry benchmarks. The 3x return on acquisition cost and the Rs 60 cr entry price are heuristics. The Rs 100 cr ceiling, Rs 4-5 cr cheques and Rs 500-1,000 cr target come from the 20 Nov call with Sauce.',
};

export const V3_PLAY_GATES = [
  { k: 'P', name: 'Product margin', rule: 'Gross margin 55%+, contribution 35%+ on owned channels' },
  { k: 'L', name: 'Learning outcome', rule: '30%+ of buyers cite the outcome as the reason' },
  { k: 'A', name: 'Advantage', rule: 'Registered design and 40%+ organic customers' },
  { k: 'Y', name: 'Yield from repeat', rule: '2.5 orders at CAC up to 285, or 2.0 at up to 228. Watch zone: 2.0 at up to 330. Kill below 1.5 orders' },
];

export const V3_SCENARIOS = [
  { outcome: 'Complete write-off', chance: 30, equity: '0 cr', proceeds: 0, multiple: 0, why: 'Fails, nothing returned' },
  { outcome: 'Distressed exit', chance: 15, equity: '5 cr', proceeds: 0.7, multiple: 0.14, why: 'Debt and 1x preference first' },
  { outcome: 'Sustainable small business', chance: 20, equity: '60 cr', proceeds: 5, multiple: 1, why: 'Preference returns the cheque' },
  { outcome: 'Moderate success', chance: 20, equity: '225 cr', proceeds: 10.7, multiple: 2.13, why: '150 cr revenue at 1.5x' },
  { outcome: 'Strong exit', chance: 12, equity: '600 cr', proceeds: 30.2, multiple: 6.04, why: '300 cr revenue at 2x' },
  { outcome: 'Breakout', chance: 3, equity: '2,000 cr', proceeds: 103, multiple: 20.61, why: '1,000 cr revenue, exports' },
];
export const V3_ENTRY_SENSITIVITY = [{ postCr: 30, multiple: 3.8 }, { postCr: 45, multiple: 2.6 }, { postCr: 60, multiple: 2.0 }, { postCr: 90, multiple: 1.4 }];
export const V3_RETURNS_NOTE =
  'Illustrative: Rs 5 cr cheque at Rs 60 cr post (8.3%), 1x non-participating preference pari passu, dilution from explicit later rounds. The strong and breakout cases (15% of outcomes) supply about two thirds of expected proceeds. On a 150 cr fund (illustrative size) the breakout alone returns about 0.7x of the fund. Sauce fund size is unverified. This replaces the earlier 5-10x / 15-20x framing.';

export const V3_MARKET = {
  rows: [
    { driver: 'Market growth a year', cons: '7%', base: '9.5%', aggr: '12%' },
    { driver: 'Learning-led share', cons: '18-22%', base: '20-27%', aggr: '22-33%' },
    { driver: 'Addressable income tiers', cons: '78%', base: '80%', aggr: '83%' },
    { driver: 'Channel access', cons: '55%', base: '60%', aggr: '66%' },
    { driver: 'Our share of SAM', cons: '4%', base: '7%', aggr: '12%' },
    { driver: 'TAM 2034, cr', cons: '32,474', base: '39,150', aggr: '46,796' },
    { driver: 'SAM 2034, cr retail', cons: '3,065', base: '5,074', aggr: '8,459' },
    { driver: 'Brand revenue 2034, cr', cons: '98', base: '291', aggr: '851' },
    { driver: 'Operating model, year 8, cr', cons: '77', base: '281', aggr: '784' },
  ],
  note: 'India-only reaches about 281 cr in the base case, short of the 500-1,000 cr bar. The two models meet by construction (drivers were set to meet), which is not corroboration, and the calibrated spend model is not independent validation of the market size. Peak cash need 69 / 78 / 98 cr. Base EBITDA turns positive in year 8 at about 4%.',
};

export const V3_CORRECTIONS = [
  { was: 'Smartivity domestic revenue about Rs 50 cr', now: 'About Rs 31.6 cr domestic; Rs 52.7 cr includes exports' },
  { was: 'Skillmatics Rs 659 cr', now: 'Indian entity filing: Rs 103 cr revenue; India product sales about Rs 58 cr (+87%). The 659 cr figure had no primary source and was removed' },
  { was: 'Amazon referral fee 9.5%', now: 'Zero under Rs 1,000 from 16 Mar 2026' },
  { was: 'Imagimake Rs 130 cr post-money', now: 'Pidilite Rs 34 cr (US$4 m); valuation not disclosed. The 130 cr was our inference' },
  { was: 'Organic customers cost nothing', now: 'Organic customers cost 60 each' },
  { was: 'Distressed exit at an arbitrary 15%', now: 'Explicit 1x preference waterfall: 0.14x' },
  { was: 'Breakout ownership 4.1% / 3%', now: '5.2% from explicit rounds' },
  { was: "Panda's Box first", now: "Two diligence targets, Smartivity and Panda's Box, because the two scoring methods disagree" },
];
export const V3_NOTE =
  'V3 (2 Dec 2026) supersedes V2, the V2 deck and the V2 Excel, which still carry the errors corrected further down this page. Where this desk and an older document disagree, V3 wins.';

// The selection rationale. This is the part to reuse for any new industry.
export const FUNNEL = [
  { stage: 'Scope gate', in: 32, out: 11, rule: 'Consumer brand, ages 0-12, India-first, valued under Rs 100 cr', cut: 'Valuation above 100 cr or late stage (Mirana, Kido, Imagimake, PlayShifu, Skillmatics, Miko); makers or B2B suppliers on 8-10% margins (Bidso, Aditi, Candytoy); traders, not brands (Toyshine, Webby)' },
  { stage: 'Level 1: vertical economics', in: 21, out: 13, rule: 'Is the vertical growing, in scope and brand-led?', cut: 'Wood and traditional (Ariro, Shumee, Bombay Toy Co, Varnam, Desi Toys); rental and marketplace (Toyflix, The EleFant, Snooplay); ride-ons and kidult (Jammbo, Legend of Toys); institutional (Butterfly Edufields, ClassMonitor, Wiingy)' },
  { stage: 'Level 2: startup quality', in: 8, out: 3, rule: 'Verifiable, India-first and showing traction?', cut: 'JackInTheBox (14 countries, partly adult, thin evidence); Playto Labs and Magic Crate (older rounds, status unconfirmed)' },
  { stage: 'Level 3: hypotheses', in: 5, out: 0, rule: 'Does a stated hypothesis survive public evidence?', cut: "Five kept: Smartivity, Panda's Box, Gubbachhi, LiLLBUD, Wippi" },
];
export const SAFE_BUCKET = ['Imagimake', 'JackInTheBox', 'Playto Labs', 'Ariro', 'Shumee', 'Legend of Toys', 'Snooplay'];

export const EVIDENCE_CLASSES = [
  { k: 'V', name: 'Verified in a source' }, { k: 'F', name: 'Company or founder reported' }, { k: 'S', name: 'Secondary estimate' },
  { k: 'I', name: 'Our inference' }, { k: 'A', name: 'Illustrative assumption' }, { k: 'H', name: 'Unverified hypothesis' }, { k: 'U', name: 'Unknown' },
];

// Rules a thesis for ANY industry must follow. Shown in the Method tab and sent to the thesis engine.
export const METHOD_RULES = [
  'Fit first: a consumer brand, early stage, physical product, India-first, first cheque Rs 4-5 cr, valuation under Rs 100 cr, a believable path to Rs 500-1,000 cr revenue in 6-8 years.',
  'Screen in four levels and show every cut with its reason: scope gate, then vertical economics, then startup quality, then hypotheses tested against public evidence.',
  'Judge the vertical before the company: is it growing, in scope and brand-led, or is it makers, traders, services or institutions?',
  'Challenge the first conclusion. State what would prove the thesis wrong, and name the kill criteria before any cheque.',
  'Label every number with an evidence class: V verified, F founder or company reported, S secondary estimate, I inference, A illustrative assumption, H hypothesis, U unknown.',
  'Never score an unknown with a guess. Leave it unscored, score the centre on known criteria only, and widen the range (unknowns at 1 and at 5).',
  'Say what is founder-stated and unaudited. Do not mix group and entity figures; use the entity filing where one exists and say when sources conflict.',
  'Market size is a bridge, not a headline: TAM, then addressable income tiers, then channel access, then the share a 500 cr brand would need. Show three scenarios.',
  'Gates are rules, not benchmarks. Say so. Repeat purchase, contribution after channel fees and CAC decide the deal; heroes and learning claims are tested, not assumed.',
  'Returns follow entry price and selection: show outcomes with probabilities, a 1x preference waterfall and sensitivity to entry price. Do not quote a single multiple.',
  'Keep a safe bucket of borderline cuts and a corrections log. If two scoring methods disagree, say so and diligence both.',
  'If evidence is missing, say monitor only. Do not fill the gap.',
];

export function sauceMethodNotes(): string {
  return ['Sauce.vc selection method (follow it):', ...METHOD_RULES.map((r, i) => `${i + 1}. ${r}`),
    'Proceed gates: ' + V3_GATES.proceed.join('; ') + '.', 'Kill the deal if: ' + V3_GATES.kill.join('; ') + '.'].join(' ');
}
