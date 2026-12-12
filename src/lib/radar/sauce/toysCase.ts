// Sauce x Toys: synced 1-to-1 with the verified December 2026 India Toys Investment Thesis
// (22-Page External Report & 14-Slide IC Presentation).
// Unified FX: US$1 = Rs 92.55 (RBI/FBIL). Every figure retains its evidence provenance tag.

import type { CriterionKey } from './lens';

export type Tag = 'reported' | 'inferred' | 'illustrative' | 'judgement' | 'official';
export type Segment = 'STEM / learning' | 'Artisanal / heritage' | 'Mass-market';

export interface ToyStartup {
  id: string;
  name: string;
  segment: Segment;
  scores: Record<CriterionKey, number>;
  valuation: string;
  valuationCr?: number;
  evidence: 'High' | 'Medium' | 'Low';
  why: string;
  concern: string;
  /** Raised only on verified filings/disclosures; used for the Sauce Seed cap filter. */
  underCap: 'yes-inferred' | 'unclear' | 'check' | 'confirmed' | 'unknown';
}

const s = (A: number, B: number, C: number, D: number, E: number, F: number) => ({ A, B, C, D, E, F });

export const TOY_STARTUPS: ToyStartup[] = [
  {
    id: 'kalakaram',
    name: 'Kalakaram',
    segment: 'STEM / learning',
    scores: s(5, 5, 4, 5, 4, 5), // 92
    valuation: 'Rs 10 cr Shark Tank S3 post-money (Rs 60L / US$70.5K raised, May 2025) — Seed entry well under Rs 100 cr',
    valuationCr: 10,
    evidence: 'High',
    underCap: 'confirmed',
    why: 'SLIGHTLY FUNDED LEAD #1 (PLAY 15/20). Profitable Rs 5.0 cr+ FY25 (+37.6% YoY, Rs 10L PAT), 80% offline pull (45% Hamleys + 35% GT), 50-yr Sadar Bazaar craft supply chain, 105+ depleting 5%-GST DIY craft kits, 100% Amazon <Rs 1,000 (med Rs 649, -12.8% disc), and 0 active Meta ads with 23.4% D2C stockouts.',
    concern: 'Verify Hamleys sale-or-return (SOR) mix and debtor days (<60 days pass bar), pull audited FY25 Pvt Ltd financials, and verify SKU-level BIS CM/L register.',
  },
  {
    id: 'fundoolabs',
    name: 'FundooLabs',
    segment: 'STEM / learning',
    scores: s(5, 5, 4, 5, 4, 4), // 88
    valuation: 'Rs 66L Shark Tank S4 (7% equity; SailThru = Aman Gupta deal) — Seed entry well under Rs 100 cr',
    valuationCr: 9.4,
    evidence: 'High',
    underCap: 'confirmed',
    why: 'SLIGHTLY FUNDED LEAD #2 (PLAY 14/20). Razor-and-blade refill engine: DIYScience #29 Amazon 1L PVA glue refill (4.3★) + Aqua Squish refills, 100% Amazon <Rs 1,000 (med Rs 436), 78% full-MRP D2C sales, 0 Meta ads, live on Blinkit & Zepto, verified BIS 7300113797 & TM Blobbie #4971908.',
    concern: 'Pull audited FY25–26 Pvt Ltd P&L (Tofler -6.49% proved to be an unfiled UI placeholder) & Rekha Technochem boundary; fix 23% 1–2★ slime activator cap leaks (<10% pass bar).',
  },
  {
    id: 'stemplay',
    name: 'STEMPlay Labs',
    segment: 'STEM / learning',
    scores: s(5, 5, 5, 4, 3, 2), // 80
    valuation: 'Unfunded (Rs 0 VC raised; launched Oct 2025) — Sauce sets clean Seed terms',
    evidence: 'Medium',
    underCap: 'yes-inferred',
    why: 'UNFUNDED PICK #3 (PLAY 13/20 est.). Led by Aditi Prasad (Indian Girls Code); patent-pending Made-in-India interlocking bricks (WonderBriks™), Veer Hanuman (Rs 999) & PictoMath™ age ladders; signed national retail distribution deal with Funskool (26 Oct 2026).',
    concern: '0 Amazon reviews and 0 ads yet; track 6 months of Funskool national sell-through & re-orders and confirm no restrictive equity/ROFR link on cap table.',
  },
  {
    id: 'cocomoco',
    name: 'CocoMoco Kids',
    segment: 'STEM / learning',
    scores: s(4, 5, 4, 4, 3, 3), // 77
    valuation: 'Unfunded (Rs 0 VC raised; 14-yr bootstrapped brand) — clean early Seed entry',
    evidence: 'Medium',
    underCap: 'yes-inferred',
    why: 'UNFUNDED PICK #4 (PLAY 12/20 est.). 14-year organic brand (est. 2012), verified BIS CM/L-8100108899, 600+/mo Amazon velocity at Rs 264 avg price (~Rs 1.6L/mo hero SKU) inside Amazon 0%-fee birthday return-gift sweet spot; naturally bought in multi-box sets.',
    concern: 'Latest MCA filing is FY20 (stale) across dual Pvt Ltd + LLP entities; verify FY24–26 audited financials, 2nd-box repeat rate & founder ambition for a Rs 100 cr+ venture pace.',
  },
  {
    id: 'gubbachhi',
    name: 'Gubbachhi',
    segment: 'Artisanal / heritage',
    scores: s(5, 4, 4, 3, 4, 3), // 76
    valuation: 'Rs 2.0 cr raised (Rs 50L Oct 2025 + Rs 1.5 cr May 2026 via D2C Insider) — under Rs 100 cr',
    evidence: 'Medium',
    underCap: 'yes-inferred',
    why: 'FUNDED BENCH #1 (PLAY 13/20). Funded lane currently full (2/2). Strong Indian folk-art IP: 4.7★ Ramayana Puzzle (Rs 999), Stamp ART (Rs 799), verified BIS CM/L-6200269312, 29 FirstCry SKUs, and 0/3 Quick Commerce presence (untapped alpha).',
    concern: 'Co-founder Pallavi Shetty lists a concurrent Aditya Birla role (Jan 2025–Present); heaviest paid load (~47 active Meta ads) & 13 Channapatna peg-doll copycats.',
  },
  {
    id: 'pandas-box',
    name: "Panda's Box",
    segment: 'STEM / learning',
    scores: s(4, 4, 4, 3, 4, 4), // 75
    valuation: 'Rs 10 cr post-money Shark Tank S5 (Rs 1.2 cr + 2% royalty — 75% cut from Rs 40 cr ask)',
    valuationCr: 10,
    evidence: 'High',
    underCap: 'confirmed',
    why: 'CONTRAST CASE (PLAY 12/20). Largest early scale (Rs 8.77 cr FY25; 37% QC, 33% D2C, 25% Amz; 2,287★ @ 4.2★; 3/3 quick commerce) — proved Indian devotional toy demand.',
    concern: 'ST S5 disclosed 12% (FY25) / 15% (FY26 YTD) own-site repeat & EBITDA swinging +Rs 55L to -Rs 49L; 18% GST sound-IC drag (36.6% trade GM); WonderBuddy (1K+/mo), Kidsmate (Rs 699, 4.8★) & Clapstore cloning live. Re-enter only >25% cross-SKU repeat.',
  },
  {
    id: 'clapstore',
    name: 'Clapstore Toys',
    segment: 'STEM / learning',
    scores: s(4, 4, 3, 4, 3, 4), // 73
    valuation: 'Rs 10 cr post-money Shark Tank S4 All-Shark (Rs 1 cr; ~Rs 1.1–2.4 cr tracked incl. WTFund)',
    valuationCr: 10,
    evidence: 'Medium',
    underCap: 'confirmed',
    why: 'FUNDED BENCH #2 (PLAY 11/20). Funded lane full. Strong execution velocity (Rs 4.4 cr+ FY25, 18% EBITDA); former WTFund VC Vivek Kamath joined as 3rd co-founder Oct 2026.',
    concern: "Spark Switch suffers 3.6★ / 26% 1–2★ glued-battery hardware cliff; heavy -51% to -52% discounting; live Amazon audit caught Clapstore cloning Panda's Box (Mantra Krishna #5). Verify 2025 Rs 10 cr deck round unclosed.",
  },
  {
    id: 'nesta',
    name: 'Nesta Toys',
    segment: 'Artisanal / heritage',
    scores: s(4, 5, 2, 3, 3, 3), // 67
    valuation: 'Unfunded (Rs 0 VC raised; Bengaluru) — clean early entry',
    evidence: 'Medium',
    underCap: 'yes-inferred',
    why: 'UNFUNDED PICK #5 — PROVISIONAL (PLAY 9/20). Only unfunded brand with filed FY25 revenue scale (Rs 1–10 cr, +326% YoY), 35,000+ orders, 4.4★ avg & 500+ artisans.',
    concern: 'SWAP RULE ACTIVE: Replace with any unfunded learning brand scoring >=12/20. Wooden Amazon hero stalled at Rs 1,499, triggering a D2C pivot to generic Rs 399 fidgets (~37 ads in 19d) + 378% FY25 debt surge.',
  },
  {
    id: 'smartivity',
    name: 'Smartivity',
    segment: 'STEM / learning',
    scores: s(5, 1, 5, 4, 4, 5), // 75
    valuation: 'Walled off (>Rs 2.5 cr raised: $3.3–5.9M) — scale suggests near/above Rs 100 cr cap',
    evidence: 'High',
    underCap: 'check',
    why: 'OUT-OF-MANDATE BENCHMARK. Gold-standard Indian STEM efficiency: FY25 audited Rs 52.7 cr (~Rs 31.6 cr India, 40% export), 13.1% EBITDA, +Rs 4.2 cr PAT, 33.1% ROCE, 100+ patents.',
    concern: 'Breaches Sauce Seed <=Rs 2.5 cr funding cap and likely sits near/above Rs 100 cr entry valuation. Track as market benchmark & Opportunities Fund II reference only.',
  },
  {
    id: 'lillbud',
    name: 'LiLLBUD',
    segment: 'STEM / learning',
    scores: s(4, 2, 4, 4, 3, 2), // 63
    valuation: 'Walled off (>Rs 2.5 cr raised: Rs 6 cr Seed, Jun 2026 led by Zeropearl VC)',
    evidence: 'Medium',
    underCap: 'check',
    why: 'OUT-OF-MANDATE BENCHMARK. Ages 0–3 early learning with BIS silicone teethers & range expansion plans; backed by Zeropearl VC and angels.',
    concern: 'Breaches Sauce Seed <=Rs 2.5 cr cap; 0–3 age-out forces constant new-parent CAC; heavy discounting (Rs 399–499 on Rs 1,199 MRP) & near-zero branded search.',
  },
  {
    id: 'wippi',
    name: 'Wippi',
    segment: 'STEM / learning',
    scores: s(4, 2, 4, 3, 2, 2), // 58
    valuation: 'Walled off (>Rs 2.5 cr raised: US$1.2M / ~Rs 11.1 cr Seed via 12 Flags)',
    evidence: 'Low',
    underCap: 'check',
    why: 'OUT-OF-MANDATE BENCHMARK. Bengaluru screen-free AI companion answering parent screen-time worries with Indian stories (Mahabharat).',
    concern: 'Breaches <=Rs 2.5 cr Seed cap; closed hardware + voice AI carries 18% GST & LeapFrog obsolescence risk with no disclosed traction.',
  },
  {
    id: 'jackinthebox',
    name: 'JackInTheBox',
    segment: 'STEM / learning',
    scores: s(3, 2, 3, 4, 2, 2), // 53
    valuation: 'Rs 4 cr Seed (above <=Rs 2.5 cr Seed cap)',
    evidence: 'Low',
    underCap: 'check',
    why: 'DIY craft kits planning 40 to 400 SKU expansion; consumable craft repeat.',
    concern: 'Sells across 14 countries and targets adults as well as kids (weaker India-first focus); exceeds <=Rs 2.5 cr funding guardrail.',
  },
  {
    id: 'playto',
    name: 'Playto Labs',
    segment: 'STEM / learning',
    scores: s(4, 2, 3, 4, 2, 2), // 57
    valuation: 'Rs 4 cr+ Seed (older round; exceeds <=Rs 2.5 cr cap)',
    evidence: 'Low',
    underCap: 'check',
    why: 'Bengaluru engineering kits with >50% organic word-of-mouth acquisition.',
    concern: 'Older round; current active consumer traction unverified.',
  },
  {
    id: 'ariro',
    name: 'Ariro',
    segment: 'Artisanal / heritage',
    scores: s(4, 4, 3, 2, 3, 2), // 61
    valuation: 'Rs 25.2 cr (Tracxn, Jul 2025)',
    valuationCr: 25.2,
    evidence: 'High',
    underCap: 'confirmed',
    why: 'Neem-wood Montessori toys (Chennai); FY25 audited Rs 4.8 cr (+68.9% YoY), mostly D2C.',
    concern: 'Heirloom wood Negative Thesis: -32.9% PAT loss & <Rs 10 cr wooden ceiling after 6 years.',
  },
  {
    id: 'shumee',
    name: 'Shumee',
    segment: 'Artisanal / heritage',
    scores: s(4, 3, 3, 2, 4, 2), // 60
    valuation: '$1.31M raised (~Rs 12.1 cr — over <=Rs 2.5 cr cap)',
    evidence: 'High',
    underCap: 'check',
    why: 'Sustainable wooden toys (est. 2014); FY25 audited Rs 9.62 cr (net loss Rs 1.89 cr).',
    concern: '11 years in and still under Rs 10 cr — primary proof of the heirloom wooden niche ceiling.',
  },
  {
    id: 'snooplay',
    name: 'Snooplay',
    segment: 'Mass-market',
    scores: s(3, 2, 2, 3, 3, 3), // 52
    valuation: 'Rs 8 cr Pre-Series A1 (over <=Rs 2.5 cr cap)',
    evidence: 'Medium',
    underCap: 'check',
    why: 'Noida toy marketplace listing 35,000+ SKUs across 600+ brands with private label.',
    concern: 'Marketplace economics sit against Amazon, FirstCry and quick commerce; not a pure consumer brand.',
  },
  {
    id: 'elefant',
    name: 'The EleFant',
    segment: 'Mass-market',
    scores: s(3, 2, 2, 3, 2, 2), // 47
    valuation: 'Rs 6 cr Seed (2024; over <=Rs 2.5 cr cap)',
    evidence: 'Low',
    underCap: 'check',
    why: 'Toy rental library tackling the short play-life problem.',
    concern: 'Rental/logistics service rather than an owned consumer brand; heavy hygiene & damage drag.',
  },
  {
    id: 'jammbo',
    name: 'Jammbo',
    segment: 'Mass-market',
    scores: s(3, 3, 2, 2, 2, 3), // 50
    valuation: 'Bootstrapped (unverified price)',
    evidence: 'Low',
    underCap: 'unknown',
    why: 'Ride-on battery toys reaching 10,000+ offline vendors.',
    concern: 'Manufacturing/B2B heavy (8–10% factory margin profile) with thin brand differentiation.',
  },
  {
    id: 'desi-toys',
    name: 'Desi Toys',
    segment: 'Artisanal / heritage',
    scores: s(4, 4, 3, 2, 2, 1), // 56
    valuation: 'Unfunded (Shark Tank ask implied Rs 16.7 cr; no deal)',
    valuationCr: 16.7,
    evidence: 'Low',
    underCap: 'yes-inferred',
    why: 'Traditional Indian games (est. 2017) with cultural resonance and founder pricing discipline.',
    concern: 'Heirloom traditional niche; limited disclosed repeat or venture-scale velocity.',
  },
  {
    id: 'varnam',
    name: 'Varnam Craft Collective',
    segment: 'Artisanal / heritage',
    scores: s(3, 3, 3, 2, 1, 1), // 45
    valuation: 'Unfunded (craft collective)',
    evidence: 'Low',
    underCap: 'unknown',
    why: 'Contemporary Channapatna lacquerware (150+ artisans) — useful sourcing partner.',
    concern: 'Artisan design collective, not built for Rs 500–1,000 cr venture scale.',
  },
  {
    id: 'butterfly',
    name: 'Butterfly Edufields',
    segment: 'STEM / learning',
    scores: s(2, 2, 2, 3, 1, 1), // 38
    valuation: '$1.13M raised (~Rs 10.5 cr — over cap)',
    evidence: 'Low',
    underCap: 'check',
    why: 'Hyderabad STEM DIY kits for ages 2–13.',
    concern: 'Older institutional/school tilt conflicting with consumer-brand mandate.',
  },
];

export const REMOVED_COMPANIES = [
  { name: 'Mirada Creatives', reason: 'FORENSIC CUT (Contract OEM): LLP sleeve (AAL-9382, Rs 8.77 cr charges) of Strings Marketing Pvt Ltd (est. 2010, 3 Noida plants, Rs 38.13 cr FY24 OEM at 4.1% PAT).' },
  { name: 'Zephyr Toymakers', reason: 'FORENSIC CUT (Legacy OEM): 43-year family OEM whose FY24 PAT fell -76.8%, split across 3 entities including Blix Education (ST S3).' },
  { name: 'Curious Cub', reason: 'FORENSIC CUT (Family + Wood): MCA links to Sonalika Tractors promoter family; live D2C catalog is 82.6% >=Rs 1,000 heirloom wooden furniture (Rs 3K–75K).' },
  { name: 'Playbox India', reason: 'FORENSIC CUT (Conglomerate + Wood): Backed by 100-year BMJ Jaipuria Group; 92.7% >=Rs 1,000 wooden kitchens (Rs 10K–12.5K).' },
  { name: 'Little Berry', reason: 'FORENSIC CUT (Wholesaler): Unincorporated Burari, Delhi OEM / private-label wholesaler (active); not an owned-IP consumer brand.' },
  { name: 'Indic Bricks', reason: 'FORENSIC CUT (Inactive): Ekarik Pvt Ltd ("Indian LEGO" startup) confirmed Inactive on Loyal VC with dead site.' },
  { name: 'Smartivity, LiLLBUD, Wippi, Imagimake', reason: 'WALLED OFF BY RULE (>Rs 2.5 cr raised / near or above Rs 100 cr valuation cap): Track strictly as market benchmarks or Opportunities Fund II candidates.' },
  { name: 'Skillmatics, PlayShifu, Mirana, Bidso, Aditi', reason: 'OUT OF MANDATE: Export-heavy late-stage brands (Skillmatics FY26 Rs 659 cr, 87% abroad, Rs 169 cr ads) or capital-heavy B2B OEMs.' },
  { name: 'Toyshine, Webby', reason: 'TRADERS / COMPLIANCE: 45%-off marketplace resellers; live FirstCry OEM trace caught Webby PDP claiming India while legal label lists Guangdong Toys Factory.' },
];

export const TOYS_HEADLINE = {
  title: 'Yes, conditionally: back an India-first, repeat-driven learning play system',
  oneLine:
    'Room for a Rs 1,000 cr Indian toy brand exists in sub-Rs 1,000, learning-led, depleting play systems (not one-off wood or 18%-GST electronics), entered at <=Rs 60–80 cr post-money with debt-funded Sep–Jan inventory.',
  stats: [
    { value: 'Rs 39,150 cr', label: '2034 base retail market (9.53% CAGR from Rs 18,900 cr @ Rs 92.55/$)', tag: 'reported' as Tag },
    { value: '6 of 6 wins', label: 'categories where Indian BIS factories beat China landed cost (-23% to -68%)', tag: 'official' as Tag },
    { value: '93.3% <=Rs 1K', label: 'of live Zepto SKUs (n=268; -45.1% avg discount; 58% FirstCry PL)', tag: 'reported' as Tag },
    { value: '74,009 ratings', label: 'audited across 27 live SKUs: screen-free halves 1–2★ defect cliffs', tag: 'reported' as Tag },
    { value: '0.84x -> 2.52x', label: '24-month LTV:CAC moving from 1-off durable to 3 consumable orders', tag: 'inferred' as Tag },
    { value: '10–20x / 4.79x', label: 'winner MOIC @ Rs 100 cr cap (17–33x @ Rs 60 cr) · 4.79x expected @ Rs 60 cr', tag: 'illustrative' as Tag },
  ],
  recommend: [
    { step: 'Lead (2)', text: 'Open Week-1 partner calls with our two Slightly Funded leads — #1 Kalakaram (PLAY 15/20, Rs 60L raised, Rs 5 cr+ profitable, 80% offline, 0 Meta ads) and #2 FundooLabs (PLAY 14/20, Rs 66L, #29 Amazon 1L glue refill, 78% full MRP, 0 ads).' },
    { step: 'Options (3)', text: 'Track three Unfunded early bets — #3 STEMPlay Labs (13* est., Funskool deal), #4 CocoMoco Kids (12* est., 600+/mo @ Rs 264), and #5 Nesta Toys (9/20 provisional with >=12/20 swap rule). Hold Gubbachhi (13/20) & Clapstore (11/20) on the funded bench.' },
    { step: 'Gate', text: 'Wire Rs 4–5 cr at <=Rs 60–80 cr post ONLY after clearing five 100-day pass bars: >=1.5x 90d repeat, <60d AR, <=Rs 80 cr entry, <10% 1–2★ defects, and >10% net CM2; cap total equity <=Rs 100 cr & fund festive stock via TReDS.' },
  ],
  priorities: [
    '5%-GST depleting craft, MDF & refill kits (58–75% GM)',
    'Sub-Rs 1,000 gifting sweet spot (54% of learning Rs; 0% Amazon fee)',
    'Multi-age play ladders spanning ages 2–12 (never single niche)',
    'Zero-royalty Indian cultural IP or patented modular systems',
    "Rent India's 1,800+ BIS factories — never fund factory capex",
    'Zero-ad-burn offline + Amazon pull before paid D2C scaling',
    'Induction-sealed, <500g flat-pack boxes (<10% 1–2★ QA bar)',
    'Debt-fund 65–75% Sep–Jan peak stock via CC/TReDS (1.45% rev)',
    'Cap FirstCry <20% (58% private label competition)',
    'Avoid heirloom wood, closed 18% electronics & 45%-off resellers',
  ],
};

export const FIT_ROWS = [
  { says: 'First cheque (Rs 4–5 cr), often pre-scale, strictly under Rs 100 cr post-money', fit: 'All five recommended picks sit strictly <=Rs 2.5 cr raised (Kalakaram Rs 60L, FundooLabs Rs 66L, plus 3 unfunded Rs 0 VC options).', must: 'Enforce <=Rs 60–80 cr post-money entry; walk away at Rs 120 cr (expected MOIC falls to 2.40x).' },
  { says: 'India-first domestic consumer brands with a path to Rs 500–1,000 cr in 6–8 years', fit: 'Bottom-up Urban India-1 learning SAM triples from Rs 1,363 cr today to Rs 5,074 cr by 2034 (Rs 1,000 cr = 19.7% SAM / 2.55% total market).', must: 'Expand across 3–4 learning formats spanning ages 2–12; no single niche scales alone.' },
  { says: 'Own IP & high gross margins (>55%); back the brand, not the factory', fit: '5%-GST paper craft (75.6% D2C GM), MDF (70.4%) & slime refills (69.0%) crush 18%-GST sound plush (41.1% Q-comm GM) and OEMs (8–10%).', must: "Rent India's 1,800+ BIS factories; own cultural IP, design & depletion loops." },
  { says: 'Capital discipline & strong DPI (Sauce Fund I: 3.5x DPI)', fit: 'Follow KiwiCo ($1B+ on $10M VC): cap total equity <=Rs 100 cr and finance Sep–Jan festive working capital via bank CC/TReDS at 1.45% of revenue.', must: 'Never equity-fund seasonal stock spikes (Rs 320 cr equity cuts MOIC in half to 8–10x).' },
  { says: 'Existing parent consumer edge (Haus & Kinder, BabyOrgano, Loopie)', fit: 'Sauce owns newborn/baby gear & personal care while core ages 2–12 physical learning play remains completely open with zero portfolio overlap.', must: 'Validate organic pull & >=1.5x 90-day / >=2.0x 24-month same-brand repeat.' },
];

export const MARKET = {
  baseCr: 18900, baseYear: 2026, endYear: 2034, growthPct: 9.53,
  perChildUsd: [
    { label: 'India today (Rs 635)', value: 6.86 },
    { label: 'China at $4K GDP/cap', value: 35 },
    { label: 'Europe', value: 212 },
    { label: 'North America', value: 300 },
  ],
  lenses: [
    { lens: 'Base to 2034 (9.53% CAGR)', number: 'Rs 18,900 cr (2026) -> Rs 39,150 cr (2034) at unified FX Rs 92.55/$', reading: 'Conservative floor of vendor range (Rs 18,973–25,636 cr); Rs 1,000 cr = 2.55% total / 5.11% retail.' },
    { lens: 'Bottom-Up Urban India-1', number: '30M urban HHs (Rs 9,360 cr = 49.5% of India) -> Rs 1,363 cr net learning SAM today', reading: 'Explains why zero VC peers hit Rs 100 cr yet; triples to Rs 5,074 cr by 2034 (-0.21% convergence).' },
    { lens: 'No Single Niche Scales', number: 'STEM (330–570) + Crafts (760) + Building (1,130) + Wood (570) = Rs 3,030 cr ~= Plush (3,020)', reading: 'Winners must launch with a sharp hero wedge and expand across 3–4 learning formats (ages 2–12).' },
    { lens: 'Price & Age Sweet Spot', number: 'Rs 300–999 holds 54% of learning Rs; ages 2–8 hold 57.5% (Rs 10,863 cr)', reading: 'Fits Amazon 0% referral fee <=Rs 1,000 and urban birthday gifting (38–40% of wallet).' },
  ],
  sizeEstimates: [
    { source: 'Ken Research (2025)', size: 'US$2.05B (Rs 18,973 cr @ Rs 92.55)', growth: '9.6% CAGR' },
    { source: 'IMARC Group (2025 Core)', size: 'US$2.09B (Rs 19,343 cr @ Rs 92.55)', growth: '9.53% CAGR to 2034' },
    { source: 'Market Research Future', size: 'US$2.27B (Rs 21,009 cr @ Rs 92.55)', growth: '12.5% CAGR' },
    { source: 'Expert Market Research', size: 'US$2.77B (Rs 25,636 cr @ Rs 92.55)', growth: '6.4% CAGR' },
  ],
  note: 'All USD figures converted at unified RBI/FBIL fixing US$1 = Rs 92.55 (8 Dec 2026). Non-additive broader scopes (IMARC Educational / Toys & Games) excluded.',
};

export const TAILWINDS = [
  { title: 'Mandatory BIS QCO (since Jan 2021) + 70% BCD flipped trade to +$152M surplus', body: 'Chinese finished toy imports fell -83% ($235M -> $40M); 0 China factories hold BIS FMCS licences. Jun 2026 S.O. 3417(E) limits Scheme-II strictly to vetted Indian firms; BIS abolished mandatory in-house labs (Dec 2025) & cut startup MMF to Rs 19,600.', tag: 'official' as Tag },
  { title: 'Indian BIS makers beat China landed cost in 6 of 6 categories (-23% to -68%)', body: 'Spec-normalized Made-in-China vs IndiaMART (biz=10) quotes at Rs 92.55/$ prove India wins 6/6 even after Feb 2026 SWS removal (1.903x). Watch upstream choke: China still supplies 99.2% ($35.31M, +50.6% YoY) of HS 9503 00 91 toy parts (sound ICs, magnets, moulds).', tag: 'reported' as Tag },
  { title: '5% non-electric GST + Amazon 0% referral fee <=Rs 1,000 boost unit margins', body: '56th GST Council cut non-electric toys 12% -> 5% (vs 18% electric = Rs 105–126/unit wedge). Combined with Amazon 0% fee <=Rs 1,000, compact <500g flat-pack kits earn +Rs 234 to +Rs 310+ CM2 on Amazon and +Rs 368 (45%) on D2C repeat.', tag: 'official' as Tag },
  { title: 'Live shelf is 93.3% <=Rs 1,000, heavily discounted (-45.1%) & unbranded', body: 'Direct Zepto scrape (n=268, 9 Dec 2026): 50% <Rs 300, 43.3% Rs 300–1K; Toyshine, Hot Wheels & Fablue hold 47% of slots. FirstCry Home Brands hit 58% GMV (n=41 OEM trace unmasked Wood O Plast & Funvention).', tag: 'reported' as Tag },
];

export const HESITATIONS = [
  { hesitation: '1. No IP at accessible Rs 399–999 prices', winner: 'Owns zero-royalty Indian cultural IP or patented modular DIY formats instead of paying 10–15% Disney/Marvel royalties.', evidence: 'Kalakaram (100% Amazon <Rs 1K, med Rs 649, -12.8% disc), FundooLabs (med Rs 436, 78% full MRP), STEMPlay WonderBriks™ (patent-pending, Veer Hanuman Rs 999).' },
  { hesitation: '2. Low brand recall on generic shelves', winner: 'Unmistakable series packaging + offline modern trade (Hamleys/Crossword) & Amazon 4.3★+ search pull at zero paid burn.', evidence: 'Kalakaram (80% offline, 45% Hamleys) & FundooLabs (#29 Amazon 1L glue refill) both run 0 active Meta ads vs 45%-off generic traders.' },
  { hesitation: '3. Short play life kills repeat (THE #1 REAL RISK)', winner: 'Physical depletion (craft clay/paint/glue refills) & age ladders rather than one-off durables or rigid monthly boxes.', evidence: "Panda's Box disclosed 12–15% repeat (0.84x LTV:CAC on 1 order); KiwiCo hit $1B+ on $10M VC via depleting kits; 3 orders lifts LTV:CAC to 2.52x. Hard 100-day pass bar: >=1.5x 90d repeat." },
  { hesitation: '4. Premium wooden niches stall under Rs 10 cr', winner: 'Auto-pass on heirloom wooden decor; back 5%-GST paper, MDF, slime & modular play systems earning 58–75% GM.', evidence: "Audited FY25 RoC confirms Shumee Rs 9.62 cr (11 yrs) & Ariro Rs 4.8 cr (-32.9% PAT); Nesta's Rs 1,499 wood hero stalled, forcing a fidget pivot." },
  { hesitation: '5. Distribution & FirstCry private label risk', winner: 'Use Amazon 0%-fee & Hamleys/Crossword for profitable acquisition, Q-comm for gifting trial, and cap FirstCry <20%.', evidence: "FirstCry Home Brands rose to 58% India GMV; Q-comm takes 28–32% + paid ads (Panda's buys 4 top-20 Instamart ads). Compact <500g boxes cut Easy Ship freight by Rs 70–100." },
];

export const AGE_BANDS = [
  { band: '0-2', decides: 'Parent & gifters (9.5% spend)', play: 'Worst defect cliff: 16.4% 1–2★ (48% hardware/switch failure)', lever: 'Zero glued electronics; durable sensory play', examples: "Nesta, Panda's Box, Clapstore (26% 1–2★)" },
  { band: '2-5', decides: 'Parent decides (27.6% spend)', play: 'Cleanest band: 7.0% 1–2★ (4.38★ avg across 9,360 ratings)', lever: 'Giftable Rs 499–899 screen-free series', examples: 'Skillmatics (4% 1–2★), Gubbachhi (4.7★), CocoMoco' },
  { band: '5-8', decides: 'Child + parent (29.9% spend)', play: 'Peak churn: 25.7% <=3★ (slime cap leaks & AR iPad lag)', lever: 'Induction-sealed refills & depleting DIY crafts', examples: 'Kalakaram, FundooLabs (23% leak fixable), STEMPlay' },
  { band: '8-12', decides: 'Child leads; gifter pays (33.1%)', play: 'Precision bar: 7.3% 1–2★ (LEGO Technic 4.6★ / 3% 1–2★)', lever: 'Sealed MDF, modular upgrades & full refills', examples: 'LEGO, Smartivity, Kalakaram, STEMPlay' },
];

export const PLAYS = [
  { key: 'A', name: 'Brand and IP-led', what: 'Own character or cultural IP sold across 4 ages', scores: { market: 4, defensibility: 3, repeat: 4, path: 4, fit: 4 } },
  { key: 'B', name: 'Distribution / OEM-led', what: 'Contract manufacturing + distributors (Urban Tots Rs 125 cr, 83d AR)', scores: { market: 4, defensibility: 2, repeat: 2, path: 3, fit: 2 } },
  { key: 'C', name: 'Learning-led product system', what: 'Depleting kits, refills & age ladders with owned cultural/format IP', scores: { market: 3, defensibility: 4, repeat: 4, path: 4, fit: 5 } },
];
export const PLAY_CRITERIA = [
  { key: 'market', label: 'Market size' }, { key: 'defensibility', label: 'Defensibility' }, { key: 'repeat', label: 'Repeat' },
  { key: 'path', label: 'Path to Rs 1,000 cr' }, { key: 'fit', label: 'Fit with Sauce' },
] as const;

export const LEAPFROG = [
  { head: 'The boom & closed-hardware trap ($680M -> $72M)', body: 'SEC 10-Ks show LeapFrog peaked at $680M (51.4% GM) on closed LeapPad cartridges, briefly rebounded to $581M on $99 kid tablets, then collapsed to $225M (11.1% GM, >$320M post-IPO losses, $179M burned in 21m) when iPads and $50 Fire Kids shattered closed silicon.' },
  { head: 'VTech distressed takeout (0.32x sales)', body: 'VTech acquired LeapFrog in 2016 for $72M ($1.00/sh vs $47 peak = -97.9% wipeout). Iron rules for Sauce: zero closed kid hardware, sell screen-free anti-tablet play, favor physical depletion over cartridges, and never equity-fund peak stock.' },
  { head: 'What to copy instead: KiwiCo ($1B+ on $10M VC)', body: 'KiwiCo crossed $1B+ lifetime revenue on just $10M total VC (zero equity since 2015, 7 profitable years) via depleting DIY craft/science kits and 0–14+ age ladders — ported to India without rigid monthly subscriptions (Flintobox fell -90.7%).' },
];

export const GTM = {
  marketing: [
    "Zero-burn organic pull first: #1 Kalakaram (80% offline, 45% Hamleys) & #2 FundooLabs (#29 Amazon 1L glue refill) both spend Rs 0 on Meta ads — avoiding Skillmatics' Rs 169 cr ad bill (25.6% of sales).",
    'Creator reels & gifting occasions second: Disciplined paid ads only after proving >=1.5x 90-day repeat and <10% 1–2★ defects; avoid flat 50% discounting that erodes brand recall.',
  ],
  sequence: [
    { stage: 'Months 0-6', channel: 'Amazon <=Rs 1,000 (0% referral fee) + D2C refills + compact Q-comm gifting', evidence: 'Compact <500g flat-pack kits earn +Rs 234 to +Rs 310+ CM2 on Amazon and +Rs 368 (45%) on D2C repeat.' },
    { stage: 'Months 6-18', channel: 'Modern trade (Hamleys 100+ stores, Crossword 133 stores) + selective Q-comm', evidence: 'Hamleys drives 45% of Kalakaram; Crossword earns 35–40% rev from toys/gifting. Cap FirstCry <20% (58% PL).' },
    { stage: '18 months on', channel: 'Tier-2 gifting + bank CC/TReDS debt-funded Sep–Jan festive inventory', evidence: '65–75% of annual demand hits Sep–Jan; TReDS/CC funds peak working capital at 1.45% of revenue with 0% dilution.' },
  ],
  avoid: [
    'The unbranded <Rs 300 reseller trap & 18%-GST electronics: 50% of Zepto SKUs sit <Rs 300 at -45% discount; sound ICs trigger 18% GST and 17–26% 1–2★ failure cliffs.',
    "Factory capex & heavy B2B receivables: Rent India's 1,800+ BIS factories across NCR, Vasai/Pune & Gujarat; Urban Tots needed Rs 44.7 cr fixed assets + Rs 35.2 cr debt + 83 receivable days.",
  ],
};

export const SIX_TESTS = [
  { test: 'Founder-market fit & full-time commitment', pass: 'Deep craft/curriculum/supply edge with 100% full-time operator commitment.' },
  { test: 'Differentiated 5%-GST hero product (<10% 1–2★)', pass: 'Own design/moulds, verified BIS CM/L, <500g compact box & clean packaging QA.' },
  { test: 'Brand, not trader (<15% discount)', pass: 'Full-price pull on Amazon/offline with 0 or disciplined Meta ad load; never a 45%-off reseller.' },
  { test: 'Built-in repeat system (>=2.0 orders / 24m)', pass: 'Physical depletion (craft/slime refills) or age-ladder sets passing >=1.5x 90d repeat bar.' },
  { test: 'Margin & channel CM2 (>55% GM, >10% CM2)', pass: 'Gross margin >55%, net CM2 >10% post-Q-comm fees & CAC payback within 12 months.' },
  { test: 'India-first & entry valuation discipline', pass: '>60% domestic revenue path; entry <=Rs 60–80 cr post-money and <=Rs 100 cr total equity cap.' },
];

export const CONSOLIDATION = [
  { path: 'Global & India Strategic M&A', what: 'Evergreen screen-free play systems acquired for 1.5–2.0x EV/Sales.', evidence: 'Spin Master bought Melissa & Doug ($950M on $489M = 1.94x / 10.5x EBITDA) before taking a $215.4M FY25 China-tariff write-off; Pidilite backed Imagimake (1.44–2.29x).', read: 'Primary 1.5–2.0x exit anchor; China+1 tariffs raise scarcity value of India-made BIS brands.' },
  { path: 'Supply-Side / Indian Corporates', what: 'Indian conglomerates & toy exporters acquiring consumer IP brands.', evidence: 'Reliance Brands (Hamleys), Pidilite (Imagimake), Funskool (STEMPlay deal), KV Toys (Play Panda).', read: 'Strong domestic strategic buyer pool at Rs 200–1,000 cr scale.' },
  { path: 'Public Markets & Retail Platforms', what: 'Listed kids/consumer platforms or domestic IPO.', evidence: 'FirstCry/Brainbees (0.88x EV/Sales), Spin Master (0.89x), Mattel (1.15x).', read: 'Underwrite strictly at 1.5–2.0x sales (never Pop Mart 3.45x blind-box hype).' },
];

export const DEALS = [
  { deal: 'Melissa & Doug (Spin Master, Jan 2024)', value: '$950M on $489M sales (10.5x EBITDA; $215.4M FY25 China-tariff write-off)', multiple: 1.94 as number | null, note: 'primary screen-free exit anchor' },
  { deal: 'Imagimake (Pidilite Ventures)', value: 'Rs 34–54 cr stake -> Rs 130–206 cr implied EV on Rs 90.1 cr FY25 rev', multiple: 1.85 as number | null, note: 'India strategic comp (1.44–2.29x)' },
  { deal: 'Mattel / Spin Master / FirstCry (Live Dec 2026)', value: 'Mattel 1.15x · Spin Master 0.89x · FirstCry NSE 0.88x EV/Sales', multiple: 1.15 as number | null, note: 'live public peer ceiling' },
  { deal: 'LeapFrog (VTech, 2016)', value: '$72M on $225M sales after closed-tablet collapse', multiple: 0.32 as number | null, note: 'closed-hardware distress floor' },
];

export const PROOF_PACK = {
  ranOn: '9–10 Dec 2026',
  method: 'Direct live audits across Meta Ad Library (India), Shopify D2C catalogs, Amazon India BSR & copycat search, Zepto (n=268 SKUs), FirstCry /m/mfg-details/ (n=41), 74,009 live consumer ratings across 27 SKUs, and our primary urban parent survey (n=38, Nov–Dec 2026: 61% cite fast boredom, 50% unsafe/poor quality, 26% same-brand repeat, 47% prefer Made in India).',
  rows: [
    { brand: '#1 Kalakaram (Lead)', ads: '0 active Meta ads (zero paid burn); 105 D2C SKUs (23.4% OOS = working-capital constrained demand).', trends: '100% Amazon <Rs 1,000 (med Rs 649, -12.8% disc); 80% offline (45% Hamleys + 35% GT).', blinkit: '0/3 Quick Commerce — clean immediate onboarding alpha.' },
    { brand: '#2 FundooLabs (Lead)', ads: '0 active Meta ads across FundooLabs & DIYScience; 78% of D2C SKUs sold at full MRP.', trends: '#29 Amazon 1L PVA glue refill (4.3★); BIS 7300113797 & TM #4971908 verified; fix 23% 1–2★ slime cap leaks.', blinkit: 'Live on Blinkit & Zepto; Swiggy Instamart open.' },
    { brand: '#3 STEMPlay / #4 CocoMoco', ads: 'STEMPlay: 0 ads (Funskool deal 26 Oct 2026). CocoMoco: organic pull, 600+/mo @ Rs 264 (~Rs 1.6L/mo), BIS 8100108899.', trends: 'STEMPlay: patent-pending WonderBriks™ (0 Amz reviews yet). CocoMoco: 14-yr organic brand (stale FY20 MCA).', blinkit: 'Untapped Q-comm gifting upside post-gate verification.' },
    { brand: '#5 Nesta (Prov.) & Bench', ads: 'Nesta: ~37 Meta ads in 19d on Rs 399 fidget pivot. Gubbachhi (Bench #1): ~47 ads (83d). Clapstore (Bench #2): ~33 ads, -52% disc.', trends: "Gubbachhi: 4.7★ Ramayana puzzle. Clapstore: 26% 1–2★ Spark Switch + caught cloning Panda's Box.", blinkit: 'Gubbachhi 0/3 QC (alpha); Nesta Zepto Nova C1.' },
    { brand: "Panda's Box (Contrast)", ads: '>=17 Meta ads (running 231d) + 4 paid Ads in top-20 Instamart plush; -34.8% D2C disc.', trends: 'ST S5 disclosed 12–15% repeat & -Rs 49L EBITDA; WonderBuddy (1K+/mo) & Kidsmate (Rs 699, 4.8★) cloning live.', blinkit: 'Live 3/3 QC — proves demand, exposes 18% GST + ad squeeze.' },
  ],
};

export type Severity = 'high' | 'medium' | 'low';
export const RISKS: Array<{ id: number; risk: string; evidence: string; fix: string; likelihood: 1 | 2 | 3; impact: 1 | 2 | 3 }> = [
  { id: 1, risk: 'Parents do not re-buy (repeat <1.5x)', evidence: "Panda's Box disclosed 12–15% repeat; Flintobox crashed -91%; 1-order D2C earns 0.84x LTV:CAC.", fix: '100-day pass bar >=1.5x 90d same-brand repeat from raw cohorts; under 1.3x restrict to offline depleting crafts.', likelihood: 3, impact: 3 },
  { id: 2, risk: 'Offline / Hamleys SOR cash trap', evidence: 'Kalakaram gets 45% revenue from Hamleys; B2B toy trade can stretch (Urban Tots hit 83 rec. days).', fix: '100-day pass bar <60 receivable days from ledger; >90 days re-ranks slate (promote FundooLabs / Bench).', likelihood: 2, impact: 3 },
  { id: 3, risk: 'Product & packaging defects trigger churn', evidence: "74,009 ratings audit: Clapstore Spark 26% 1–2★; FundooLabs slime 23% 1–2★ cap leaks; Panda's Ganesha 17%.", fix: '100-day pass bar <10% 1–2★ on top SKUs; >16% requires induction-seal / QA fix before wiring cheque.', likelihood: 3, impact: 2 },
  { id: 4, risk: 'Entry valuation or over-dilution breaks fund math', evidence: 'Pure-play exits cap at 1.5–2.0x sales; entering at Rs 120 cr drops expected MOIC to 2.40x; Rs 320 cr equity halves MOIC.', fix: 'Hard entry ceiling <=Rs 80 cr post (target Rs 40–60 cr); cap total equity <=Rs 100 cr + 1.45% TReDS festive debt.', likelihood: 2, impact: 3 },
  { id: 5, risk: 'Channel squeeze & FirstCry private label', evidence: 'Q-comm takes 28–32% + paid ads; FirstCry Home Brands hit 58% India GMV.', fix: 'Pass bar >10% net CM2 post-Q-comm; cap FirstCry <20%; lean on Amazon 0%-fee <=Rs 1,000 & MT.', likelihood: 3, impact: 2 },
  { id: 6, risk: 'Upstream $35.3M China parts & 18% GST drag', evidence: 'China supplies 99.2% of HS 9503 00 91 sound ICs/magnets (+50.6% YoY); 18% electric GST crushes GM to 41%.', fix: 'Back 90–100% INR-sourced, 5%-GST non-electric crafts, refills & modular bricks.', likelihood: 2, impact: 2 },
  { id: 7, risk: 'Clone swarms on unpatented hits', evidence: "WonderBuddy (1K+/mo), Kidsmate (Rs 699) & Clapstore cloned Panda's Box live on Amazon.", fix: 'Require registered IP/patents, multi-SKU series & offline shelf moats (Hamleys/Funskool).', likelihood: 2, impact: 3 },
];

export const FIRST_MOVE = {
  headline: 'Open Week-1 calls with #1 Kalakaram & #2 FundooLabs; track 3 unfunded bets under five pass bars',
  why: "Out of 64 firms screened strictly inside Sauce's <=Rs 2.5 cr Seed cap, Kalakaram (PLAY 15/20, Rs 60L, Rs 5 cr+ profitable, 80% offline, 0 ads) and FundooLabs (PLAY 14/20, Rs 66L, #29 1L glue refill, 78% full MRP, 0 ads) lead our Slightly Funded lane. STEMPlay Labs (13* est.), CocoMoco Kids (12* est.) and provisional Nesta Toys (9/20, swap rule >=12/20) hold our 3 Unfunded early options — with Gubbachhi (13/20) & Clapstore (11/20) on the funded bench and Panda's Box (12/20) as our contrast case.",
  terms: 'Target lead cheque: Rs 4–5 cr at Rs 40–60 cr post-money (hard walk-away >Rs 80 cr). At Rs 60 cr post (8.33% -> 5.0% exit under KiwiCo <=Rs 100 cr equity cap + 1.45% TReDS festive debt), expected MOIC is 4.79x and breakout MOIC is 15–20x (17.5x at 1.75x sales).',
  dataRequest: [
    'Audited FY25 & FY26 YTD P&L, channel revenue split (offline / Amazon / D2C / Q-comm) & debtor ageing (<60d bar)',
    'Raw order cohorts showing 30-, 90- and 180-day same-brand repeat (>=1.5x 90d pass bar)',
    'SKU-level gross margin & post-ad channel CM2 (>55% GM, >10% net CM2 bar)',
    'Top-10 SKU 12-month defect/return logs & packaging QA (<10% 1–2★ pass bar)',
    'Complete BIS CM/L licence register, trademark/patent filings & physical Top-10 SKU box audit',
    'Clean cap table, related-party boundaries (e.g. Rekha Technochem) & co-founder full-time confirmation',
  ],
  note: 'All five 100-day pass bars and fallback triggers execute before term-sheet wiring.',
};

export const RIGHT_TO_WIN = [
  { company: 'Kalakaram', domain: 'DIY Arts & Crafts Consumables (Ages 4–14)', beat: 'Generic craft kits (Toyshine, Imagimake) & unorganised Sadar Bazaar boxes', win: '50-yr craft supply chain, 105+ depleting 5%-GST kits, 45% Hamleys offline moat, 100% Amazon <Rs 1,000 (-12.8% disc) & 0 Meta ad burn with 23.4% D2C OOS.', erode: 'Heavy Hamleys SOR returns (>90d AR) or failure to transition into quick commerce.', moat: { Hero: 2, Learning: 2, IP: 1, Repeat: 2, Traction: 2, Search: 1 } },
  { company: 'FundooLabs', domain: 'STEM, Slime & Refillable Sensory Systems (Ages 4–14)', beat: 'HOTKEI (Rs 249), Einstein Box & Skillmatics activity kits', win: 'True razor-and-blade refills (#29 Amazon 1L PVA glue 4.3★, Aqua Squish refills), 78% full MRP D2C, verified BIS 7300113797 & TM Blobbie #4971908, 0 Meta ads.', erode: 'Unfixed 23% 1–2★ slime cap leaks or unverified FY25 Pvt Ltd financials.', moat: { Hero: 2, Learning: 2, IP: 2, Repeat: 2, Traction: 1, Search: 1 } },
  { company: 'STEMPlay Labs', domain: 'Modular Interlocking Bricks & Math Ladders (Ages 4–12)', beat: 'LEGO (premium), generic blocks & Smartivity STEM kits', win: 'Patent-pending Made-in-India WonderBriks™, Veer Hanuman cultural IP (Rs 999), PictoMath™ levels & 26 Oct 2026 Funskool national retail distribution deal.', erode: 'Slow retail sell-through at Funskool or restrictive cap-table/ROFR terms.', moat: { Hero: 2, Learning: 2, IP: 2, Repeat: 2, Traction: 1, Search: 0 } },
  { company: 'CocoMoco Kids', domain: 'Sub-Rs 300 Flat-Pack Activity & Geography Boxes (Ages 3–12)', beat: 'Generic return-gift flashcards & Skillmatics travel sets', win: '14-year organic brand trust, BIS CM/L-8100108899, 600+/mo Amazon velocity at Rs 264 avg inside 0%-fee sweet spot; multi-box set buying.', erode: 'Stale FY20 filings, dual-entity sprawl or lifestyle growth ceiling.', moat: { Hero: 2, Learning: 2, IP: 1, Repeat: 1, Traction: 1, Search: 1 } },
  { company: 'Gubbachhi', domain: 'Indian Folk-Art Puzzles & Craft Systems (Ages 0–8 · Bench #1)', beat: 'Skillmatics & generic wooden puzzles', win: '4.7★ Ramayana puzzle, Madhubani/Stamp ART design language, BIS 6200269312, 29 FirstCry SKUs & 0/3 quick-commerce alpha.', erode: 'Co-founder concurrent Aditya Birla role, ~47 Meta ads CAC & 13 peg-doll clones.', moat: { Hero: 2, Learning: 1, IP: 2, Repeat: 1, Traction: 1, Search: 0 } },
  { company: "Panda's Box", domain: 'Devotional Sound Plush (Ages 0–6 · Contrast Case)', beat: 'WonderBuddy (#1/#2, 1K+/mo), Kidsmate (Rs 699, 4.8★) & Clapstore (#5)', win: 'Pioneered mantra-chanting plush (Rs 8.77 cr FY25, 2,287★, 3/3 quick commerce).', erode: '12–15% repeat (ST S5), -Rs 49L EBITDA, 18% GST sound-IC drag & live clone swarm. Re-enter only >25% repeat.', moat: { Hero: 2, Learning: 1, IP: 1, Repeat: 0, Traction: 2, Search: 1 } },
];

export const TOYS_SOURCES =
  '220+ Primary Sources Verified Dec 2026: Toys QCO (2021), Gazette S.O. 3417(E) (Jun 2026), BIS Circulars (Dec 2025–Sep 2026), PIB 56th GST Council, DGCI&S HS 9503 00 91, MCA/RoC filings across 8 Indian peers & 12 startups, Brainbees Q2 FY27 NSE Deck, Pidilite SEBI Reg 30, LeapFrog SEC 10-K/14D-9, Spin Master 2025 AR, Live Zepto (n=268), FirstCry OEM trace (n=41), 74,009 live Amazon/FirstCry ratings, primary urban parent survey (n=38, Nov–Dec 2026), and live Meta Ad Library audits. Unified FX: US$1 = Rs 92.55.';

export const TOYS_LIMITS = [
  'Private FY25–26 rupee P&Ls & raw customer repeat cohorts for Kalakaram, FundooLabs, STEMPlay and CocoMoco require Week-1 founder data-room verification.',
  'Hamleys/Crossword private SOR vs outright terms & debtor days (<60d bar) must be verified directly from ledgers.',
  'STEMPlay Labs (0 Amazon reviews) and CocoMoco Kids (FY20 latest MCA filing) carry estimated PLAY scores pending commercial sell-through and updated filings.',
  'Nesta Toys holds slot #5 strictly provisionally under an explicit swap rule for any unfunded learning brand scoring >=12/20.',
];
