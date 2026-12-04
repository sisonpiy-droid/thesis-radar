// Sauce x Toys: structured from the research documents the user supplied
// (Investment thesis, Thesis extension, Startup selection rationale; Nov 2026).
// Every figure keeps the tag its source gave it: reported, inferred, illustrative or judgement.
// Nothing here is new research; it is the user's own work made interactive.

import type { CriterionKey } from './lens';

export type Tag = 'reported' | 'inferred' | 'illustrative' | 'judgement' | 'official';
export type Segment = 'STEM / learning' | 'Artisanal / heritage' | 'Mass-market';

export interface ToyStartup {
  id: string;
  name: string;
  segment: Segment;
  scores: Record<CriterionKey, number>;
  valuation: string;
  valuationCr?: number; // only where a figure was given
  evidence: 'High' | 'Medium' | 'Low';
  why: string;
  concern: string;
  /** Raised only on data the documents give; used for the cap filter. */
  underCap: 'yes-inferred' | 'unclear' | 'check' | 'confirmed' | 'unknown';
}

const s = (A: number, B: number, C: number, D: number, E: number, F: number) => ({ A, B, C, D, E, F });

export const TOY_STARTUPS: ToyStartup[] = [
  { id: 'lillbud', name: 'LiLLBUD', segment: 'STEM / learning', scores: s(5, 5, 4, 4, 3, 3), valuation: 'Not disclosed; Rs 6 cr seed (Jun 2026), likely well under Rs 100 cr (inferred)', evidence: 'Medium', underCap: 'yes-inferred',
    why: 'Early learning for ages 0-3. Rs 6 cr seed led by Zeropearl VC with angels including Kunal Shah. Plans about 100 new SKUs for the 18-36 month group, so it can build a range and a repeat basket. The early-years category has a safety and certification angle.',
    concern: 'Very young; no revenue disclosed. Needs proof that parents remember the brand name, the exact reason Sauce lost conviction on earlier toy brands.' },
  { id: 'pandas-box', name: "Panda's Box", segment: 'STEM / learning', scores: s(5, 4, 4, 4, 3, 3), valuation: 'Not disclosed; Rs 1.2 cr Shark Tank round, likely well under Rs 100 cr (inferred)', evidence: 'Medium', underCap: 'yes-inferred',
    why: 'Screen-free, culturally rooted learning products for ages 0-6, founded Apr 2022 in Delhi-NCR. Founder states a monthly run rate of about Rs 1.5 cr, up from Rs 55 lakh revenue in FY23. Culture-led design is a real point of differentiation. Mostly direct-to-consumer.',
    concern: 'Run rate is founder-stated and unaudited. Mantra plush toys are a narrow hero product, and the brand has shipped to the US since Dec 2023, so check how India-first it really is.' },
  { id: 'gubbachhi', name: 'Gubbachhi', segment: 'Artisanal / heritage', scores: s(5, 5, 4, 3, 3, 2), valuation: 'Pre-seed; Rs 1.5 cr extension, so very small (inferred)', evidence: 'Medium', underCap: 'yes-inferred',
    why: 'Indian-heritage educational toys, founded 2023 in Bengaluru. Pre-seed in Oct 2025, then a Rs 1.5 cr extension in May 2026 led by D2C Insider. About 80% of revenue comes through its own website, so the brand is being built directly with customers.',
    concern: 'Craft-led supply is hard to scale. ARR and repeat-rate claims seen in snippets are unverified, and the early premium-wood brands Sauce named show how this niche can stall.' },
  { id: 'smartivity', name: 'Smartivity', segment: 'STEM / learning', scores: s(5, 2, 4, 4, 3, 4), valuation: 'Not disclosed; scale suggests it may be near or above Rs 100 cr. Verify first', evidence: 'Medium', underCap: 'check',
    why: 'The most proven consumer STEM brand on the list: DIY science, art and craft kits, founded 2015, FY25 revenue Rs 52.7 cr (Inc42 Datalabs; another source gives a Rs 50-75 cr band). Earlier funding came from S Chand and angel or family-office investors, so Sauce could be a first institutional lead.',
    concern: 'Valuation may fail the sub-Rs 100 cr filter. Even at Rs 52.7 cr, reaching Rs 500 cr in 6-8 years needs roughly 10x. Kits are a crowded category.' },
  { id: 'wippi', name: 'Wippi', segment: 'STEM / learning', scores: s(4, 5, 4, 3, 1, 3), valuation: '$1.2 Mn seed (12 Flags), likely under Rs 100 cr (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: "Bengaluru children's technology startup building screen-free AI toys. Fits the electronic-toys vertical Sauce listed and answers parents' screen-time worry. Seed led by 12 Flags with Warmup, Ventana and Ruvento.",
    concern: 'No traction data found, and the target age range is not confirmed. Hardware plus voice AI is capital-hungry and the product is unproven.' },
  { id: 'jackinthebox', name: 'JackInTheBox', segment: 'STEM / learning', scores: s(3, 5, 3, 4, 2, 2), valuation: 'Rs 4 cr seed, likely small (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: 'DIY craft kits. Rs 4 cr seed advised by Bestvantage with Think Spark; plans to grow from 40 to 400 SKUs. Kits give natural repeat purchases.',
    concern: 'Sells in 14 countries and targets adults as well as kids, so it is less India-first and partly out of scope. Revenue and profitability are not disclosed.' },
  { id: 'playto', name: 'Playto Labs', segment: 'STEM / learning', scores: s(4, 4, 3, 4, 2, 2), valuation: 'Rs 4 cr+ seed (older round), likely small (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: 'Bengaluru kits that teach kids engineering and product-development skills; subscription-style repeat. Seed led by Inflection Point Ventures, and more than half of customers came by word of mouth or organic channels, which suggests real brand pull.',
    concern: 'The round is older and its date was not confirmed. Check the company is still operating and still selling to consumers.' },
  { id: 'ariro', name: 'Ariro', segment: 'Artisanal / heritage', scores: s(5, 5, 3, 2, 3, 1), valuation: 'Rs 25.2 cr (Tracxn, Jul 2025)', valuationCr: 25.2, evidence: 'High', underCap: 'confirmed',
    why: 'Neem-wood Montessori toys, founded 2020 in Chennai. The cheapest known entry price on the list. FY25 revenue Rs 4.8 cr, up 68.9%, mostly direct-to-consumer.',
    concern: 'Sauce named Areedo/Ariro as an example of premium wooden toys that did not scale. Revenue is small and a gap between earlier projections and implied FY24 revenue needs checking.' },
  { id: 'shumee', name: 'Shumee', segment: 'Artisanal / heritage', scores: s(5, 4, 3, 2, 4, 1), valuation: 'Not disclosed; $1.31 Mn raised in total, likely modest (inferred)', evidence: 'Medium', underCap: 'yes-inferred',
    why: 'Sustainable wooden toys for ages 0-8, founded 2014. FY25 revenue Rs 9.62 cr (record) with net loss narrowing to Rs 1.89 cr. Has not raised since 2021, so it may welcome growth capital.',
    concern: 'Ten years in and still under Rs 10 cr, about 25% annual growth. Same premium-wood ceiling that Sauce flagged.' },
  { id: 'snooplay', name: 'Snooplay', segment: 'Mass-market', scores: s(3, 4, 2, 3, 3, 3), valuation: 'Not disclosed; Rs 8 cr round, likely under Rs 100 cr (inferred)', evidence: 'Medium', underCap: 'yes-inferred',
    why: 'Noida toy marketplace with a buyback programme and private-label toys. Lists 35,000+ toys from 600+ brands, giving rich data on what Indian parents buy. Rs 8 cr pre-Series A1 led by Pravek Family Office.',
    concern: 'Marketplace economics sit against Amazon, FirstCry and quick commerce. Only the private-label part looks like a brand.' },
  { id: 'elefant', name: 'The EleFant', segment: 'Mass-market', scores: s(3, 5, 2, 3, 2, 2), valuation: 'Rs 6 cr seed (2024), likely small (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: 'Toy rental library using home-based women librarians. 13,000 registered and 1,000 paid users at the time of the seed. Tackles the 1-2 month play-life problem head-on.',
    concern: 'A rental model is not a brand, and hygiene, damage and logistics costs are heavy. Figures are from 2024.' },
  { id: 'magic-crate', name: 'Magic Crate', segment: 'STEM / learning', scores: s(5, 2, 3, 4, 1, 2), valuation: 'Undisclosed seed (Aarin Capital, TV Mohandas Pai)', evidence: 'Low', underCap: 'unknown',
    why: 'Bangalore early-childhood learning crates, a subscription format that creates repeat purchase. Reported 50% month-on-month growth and shipments to 1,200+ pin codes.',
    concern: 'The article is old and the company may not be active. Treat as a lead to check, not a candidate.' },
  { id: 'jammbo', name: 'Jammbo', segment: 'Mass-market', scores: s(4, 3, 2, 2, 2, 3), valuation: 'No equity round found (bootstrapped), price unknown', evidence: 'Low', underCap: 'unknown',
    why: 'Founded 2023; ride-on battery toys. Claims ARR above Rs 50 cr in its first year, of which about Rs 20 cr is offline B2B. Reaches 10,000+ vendors including tier 2-4 cities.',
    concern: 'Largely a manufacturer with thin design differentiation, and the Rs 50 cr claim mixes B2B and B2C. Sauce sees manufacturer margins at 8-10%.' },
  { id: 'toyflix', name: 'Toyflix', segment: 'Mass-market', scores: s(3, 5, 2, 3, 2, 1), valuation: 'Funding conflicts: about $1 Mn vs $121K across sources', evidence: 'Low', underCap: 'yes-inferred',
    why: 'Bengaluru toy subscription, founded 2022. Cheap entry and a rental model aimed at the short play-life problem.',
    concern: 'Same model risk as The EleFant; FY25 revenue is under Rs 10 cr and sources disagree on funding.' },
  { id: 'classmonitor', name: 'ClassMonitor', segment: 'STEM / learning', scores: s(3, 4, 2, 4, 1, 2), valuation: 'Rs 3.5 cr pre-Series A (older round), likely small (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: 'Indore learning kits for ages 0-8 with 250+ DIY activities, plus a network of 100+ mothers acting as local distributors.',
    concern: 'Older round, mixed B2B and B2C, homeschooling focus. Status and current revenue unverified.' },
  { id: 'legend-of-toys', name: 'Legend of Toys', segment: 'Mass-market', scores: s(2, 2, 4, 4, 1, 3), valuation: 'About Rs 70 cr post-money in Apr 2025; likely higher after the May 2026 round', valuationCr: 70, evidence: 'Low', underCap: 'check',
    why: 'Bengaluru D2C brand with a story-driven premium range and strong investors (Rs 21 cr pre-Series A, May 2026). The best example of design-led toy branding on the list.',
    concern: "Mainly a kidult collector brand, and adult collectibles are out of Sauce's scope. Claimed Rs 30 cr ARR compares with Rs 1.65 cr audited FY25 in earlier research, and the valuation is probably above Rs 100 cr now." },
  { id: 'wiingy', name: 'Wiingy', segment: 'STEM / learning', scores: s(3, 5, 2, 2, 1, 2), valuation: '$400K angel round (older), likely small (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: 'Robotics-kit startup that raised $400K to build its kit supply chain. Fits the STEM kit vertical at a tiny entry price.',
    concern: 'Older round, no traction data, and it may sell to schools. Verify status before spending time.' },
  { id: 'desi-toys', name: 'Desi Toys', segment: 'Artisanal / heritage', scores: s(4, 4, 3, 2, 1, 1), valuation: 'Shark Tank ask implied about Rs 16.7 cr (no deal)', valuationCr: 16.7, evidence: 'Low', underCap: 'yes-inferred',
    why: 'Thane brand of traditional Indian games and toys, founded 2017. Culturally resonant, and the founder turned down a weak offer, which shows discipline on price.',
    concern: 'No institutional funding and no revenue data found.' },
  { id: 'varnam', name: 'Varnam Craft Collective', segment: 'Artisanal / heritage', scores: s(4, 3, 3, 2, 1, 1), valuation: 'Unfunded; price unknown', evidence: 'Low', underCap: 'unknown',
    why: 'Contemporary Channapatna lacquerware toys, working with 150+ artisans. Strong craft story and a possible sourcing partner for a portfolio brand.',
    concern: 'A design-led craft collective, not built for venture-scale growth. Revenue data is old.' },
  { id: 'butterfly', name: 'Butterfly Edufields', segment: 'STEM / learning', scores: s(2, 4, 2, 3, 1, 1), valuation: 'About $1.13 Mn raised in total, likely small (inferred)', evidence: 'Low', underCap: 'yes-inferred',
    why: 'Hyderabad STEM DIY kits for ages 2-13, backed by Aavishkaar. Listed to complete the STEM bucket.',
    concern: 'Old company, last round Sep 2022, with a school and institutional tilt that conflicts with the consumer-brand rule.' },
  { id: 'bombay-toy', name: 'Bombay Toy Company', segment: 'Artisanal / heritage', scores: s(4, 3, 2, 2, 1, 1), valuation: 'Unfunded; price unknown', evidence: 'Low', underCap: 'unknown',
    why: 'Waldorf-style handmade wooden toys from Mumbai, working with 50+ artisans.',
    concern: 'Changed owners in 2024 and has little disclosed scale.' },
];

export const REMOVED_COMPANIES = [
  { name: 'Mirana Toys', reason: 'About Rs 315 cr valuation (Tracxn); OEM-first with export orders from the US and Europe.' },
  { name: 'Imagimake', reason: 'Pidilite investing Rs 34 cr (US$4 m) for up to 26.15%; valuation not disclosed (V3: the earlier Rs 130 cr post-money was our inference, so the scope-gate cut rests on an inferred valuation). FY25 revenue about Rs 90 cr.' },
  { name: 'Kido Enterprises', reason: 'About Rs 184 cr valuation (Tracxn); mostly B2B and school sales.' },
  { name: 'PlayShifu', reason: 'Late-stage; about half of revenue is in the US (founder-reported).' },
  { name: 'Skillmatics', reason: 'Fails stage, price and export mix. V3 corrected: Indian entity FY25 revenue Rs 103 cr (+39%), India product sales about Rs 58 cr (+87%), India 62% of product sales. The old Rs 490-659 cr consolidated figure had no primary source and was removed.' },
  { name: 'Bidso, Aditi Toys, Candytoy', reason: 'Manufacturers or B2B. Sauce sees manufacturer gross margins of 8-10%; these raised Rs 36-110 cr rounds.' },
  { name: 'Toyshine, Webby', reason: 'Traders rather than brands. The Shark Tank sharks passed on Toyshine, citing a shallow moat.' },
  { name: 'Miko', reason: 'Large, hardware-heavy and well above the valuation cap.' },
];

export const TOYS_HEADLINE = {
  title: "Learning-led kids' play: a Rs 500 cr brand category waiting to be built",
  oneLine:
    "Back an India-first, learning-led kids' play brand that owns its design and cultural IP, sells systems (kits, refills, age-staged ranges) rather than one-off toys, and scales through marketplaces and quick commerce to Rs 500 cr of revenue in 6-8 years.",
  stats: [
    { value: '~Rs 19,000 cr', label: 'toy market today (bottom-up, assumed Rs 88/US$)', tag: 'inferred' as Tag },
    { value: '0.1%', label: 'of private consumption (Rs 179.7 lakh crore, FY25)', tag: 'official' as Tag },
    { value: '$7 vs $34', label: 'spend per child, India vs Asia (KPMG 2019 basis)', tag: 'reported' as Tag },
    { value: '9.5% a year', label: 'forecast growth to 2034 (IMARC)', tag: 'reported' as Tag },
    { value: '1.3-2.6%', label: 'share a Rs 500-1,000 cr brand needs by 2034', tag: 'inferred' as Tag },
    { value: '21', label: 'Indian startups screened', tag: 'judgement' as Tag },
  ],
  recommend: [
    { step: 'Enter', text: "Treat learning-led kids' play (ages 0-12, India-first) as a Sauce category. Write a first cheque of Rs 4-5 cr into one company valued under Rs 100 cr, ideally pre-scale, with a hero product and room to build a range." },
    { step: 'Gate', text: 'Proceed only if three proofs hold: parents recall the brand unprompted, customers reorder, and payback on customer acquisition is within a year. Kill criteria are stated up front.' },
    { step: 'Build', text: 'Use the operating bench on what toy founders lack: design and moulds, BIS certification, character and IP, and a quick-commerce and marketplace playbook. Reserve follow-on capital for the winner.' },
  ],
  priorities: [
    'Learning-led system on owned cultural IP', 'Early-learning ranges, ages 0-6', 'STEM and craft kits with refills',
    'Marketplace and quick-commerce launch first', 'Own design plus BIS certification as the moat', 'Owned channel: WhatsApp, community',
    'Premium shelves after proof (FirstCry, Hamleys)', 'Screen-free electronic or AI toys', 'Distributor and general trade, later', 'Premium wooden niche: avoid',
  ],
};

export const FIT_ROWS = [
  { says: 'First cheque, often pre-revenue, with India\'s domestic consumption story at the core', fit: 'Many promising kids\' brands are pre-scale: LiLLBUD (Rs 6 cr seed), Panda\'s Box (Rs 1.2 cr), Gubbachhi (Rs 1.5 cr extension). Spend per child is a fraction of Asian peers.', must: 'A founder with a hero product and early repeat, before the price rises.' },
  { says: 'Concentrated portfolio of 12-15 pre-seed bets, cheques of Rs 4-5 cr in Fund III', fit: 'One toy bet fits a concentrated book. Sub-Rs 100 cr valuations allow a meaningful stake for a Rs 4-5 cr cheque.', must: 'Valuation discipline: most valuations are undisclosed and must be checked on filings.' },
  { says: 'Expects several niche brands to reach the Rs 500 cr bucket, not one Rs 2,000 cr giant', fit: 'A Rs 500 cr kids\' brand needs a low-single-digit share of a fragmented market.', must: 'Proof that a toy brand can compound: the best Indian example, Smartivity, is at Rs 52.7 cr.' },
  { says: 'Premiumisation of every category; digital-first Gen Z and millennial buyers', fit: 'Parents of 0-12 buy on the same platforms; learning and safety claims support a price premium over unbranded Rs 20-200 toys.', must: 'Premium must be about learning and design, not just materials. Wooden premium niches have stalled.' },
  { says: 'Value-add capital, active diligence, founder partnership', fit: 'Toy founders need help on design, certification, IP, supply and marketing. A pivot from single toy to system is the Innovist-style move.', must: 'Regular access to data on repeat, returns and cohorts.' },
  { says: 'Brands that reach scaled profitability (Innovist, Foodcraft at Rs 500 cr); sound unit economics', fit: 'Brand gross margins above 50% beat manufacturers at 8-10%. A brand that owns design and IP can earn margin the factory cannot.', must: 'Back the brand, not the factory.' },
  { says: 'Parent customer already known: Sauce led Haus & Kinder', fit: 'Shared customer (millennial parents) and shared channels (quick commerce, marketplaces) can lower cost of launch.', must: 'A test of cross-selling through that channel.' },
];

/** Market base case; user can move growth and years in the interactive headroom panel. */
export const MARKET = {
  baseCr: 19000, baseYear: 2026, endYear: 2034, growthPct: 9.5,
  perChildUsd: [
    { label: 'India (bottom-up)', value: 7 }, { label: 'India (older vendor)', value: 4 },
    { label: 'Asia', value: 34 }, { label: 'Europe', value: 212 }, { label: 'North America', value: 300 },
  ],
  lenses: [
    { lens: 'Toys vs private consumption', number: 'About 0.1% (Rs 19,000 cr against Rs 179.7 lakh crore, FY25)', reading: 'A rounding error in the economy. Room to grow as incomes rise.' },
    { lens: 'Growth', number: 'Toys 9.5% a year vs kids\' wear 3.6% (both IMARC, 2026-34)', reading: 'Toys grow faster than their kids-category neighbour, and roughly in line with nominal GDP (8.6-10.3% recently).' },
    { lens: 'Size vs kids\' wear', number: "Kids' wear about $28 bn vs about $2.1 bn for toys (IMARC)", reading: "Kids' wear is roughly 13 times larger; toys are the under-spent kids' category." },
    { lens: 'Share needed', number: '1.3-2.6% of the 2034 market (2-4% adjusted for retailer margin)', reading: 'Well within the 5% share no brand holds today.' },
  ],
  sizeEstimates: [
    { source: 'IMARC / ResearchAndMarkets', size: 'US$2.09bn (2025)', growth: '9.53% CAGR to US$4.74bn (2034)' },
    { source: 'Ken Research', size: 'US$2.05bn (domestic retail sell-through)', growth: '9.6% CAGR' },
    { source: 'Expert Market Research', size: 'US$2.77bn', growth: '6.4% CAGR to 2035 / 12.5% CAGR (as published)' },
    { source: 'Market Research Future', size: 'US$2.4bn', growth: 'not stated' },
    { source: 'Ken Research via Reuters (LEGO)', size: '~US$1.8bn', growth: 'not stated' },
  ],
  note: 'Estimates run from about US$1.7 bn to US$6.5 bn depending on scope and publisher. The thesis uses a bottom-up base of about Rs 19,000 cr; everything above is upside. None are audited.',
};

export const TAILWINDS = [
  { title: 'Learning-led categories lead growth', body: 'Building and STEM kits and electronic or connected toys show the broadest growth signals; Grand View puts India tech toys at 14.7% a year to 2030. Alibaba category data (Jan 2026): STEM toys demand up 28.4% month on month, AI-interactive plush up 31.5%. Alibaba data is platform marketing and directional.', tag: 'reported' as Tag },
  { title: 'Regulation protects Indian makers, not weak brands', body: 'BIS quality orders and the 70% duty cut imports about 80% in four years and left India with a US$152 million toy surplus in 2025-26. BIS keeps cheap look-alikes out; it does not separate one Indian brand from another, so design, IP and brand remain the moat.', tag: 'official' as Tag },
  { title: 'Quick commerce adds launch speed and impulse demand', body: 'Funskool says if e-commerce is 100, quick commerce is 60; LEGO India gets just over 10% of sales from it; Skillmatics up to 15%. A reach amplifier and gifting engine, strong for hero SKUs, but not a moat by itself.', tag: 'reported' as Tag },
  { title: 'The shelf is fragmented and unbranded', body: 'RevenueBase lists 134 toy makers, 85 of them with under 50 employees; IndiaMART shows a long tail of Rs 19-300 toys sold by wholesalers. Manufacturers make for many brands, including FirstCry and Flipkart private labels, so design and IP are what a startup can own.', tag: 'reported' as Tag },
];

export const HESITATIONS = [
  { hesitation: 'Low brand recall: parents cannot name the brand', winner: 'Builds a character or ritual parents associate with the brand, and owns the customer relationship (own site, WhatsApp, content).', evidence: "Panda's Box: a child-creator reel passed 1M views, 50K Instagram followers (108.7K by 30 Nov 2026), and a stated 2 lakh+ children use its products. Recall data from parent interviews still to be added." },
  { hesitation: 'Short play life: toys are used for 1-2 months', winner: 'Sells systems, not single toys: kits with refills, series, age-staged boxes, bundles.', evidence: 'Smartivity (kits), Playto Labs and Magic Crate (subscription-style), Lovevery and KiwiCo abroad. Repeat figures to be verified in diligence.' },
  { hesitation: 'No IP at accessible prices', winner: 'Builds licence-free cultural and original IP (mythology, folk art, own characters) instead of paying royalties.', evidence: "Panda's Box's mantra-chanting plush; Gubbachhi's India-inspired toys. Licensors such as Peppa Pig and Harry Potter are used by makers like Bidso but cost royalties." },
  { hesitation: 'Premium niches (wooden) have not scaled', winner: 'Avoids a material-led premium. Prices on learning, design and safety at accessible ranges, in categories with repeat.', evidence: 'Shumee is at Rs 9.6 cr after ten years and Ariro at Rs 4.8 cr, which supports avoiding the wooden premium niche.' },
  { hesitation: 'Distribution (Sauce says it is not the problem)', winner: 'Uses marketplaces and quick commerce first; adds premium shelves later.', evidence: 'Skillmatics was No. 1 in educational games on Amazon within six months; Rabitat says it reached a Rs 70-80 cr run rate without distributors (company claim).' },
];

export const AGE_BANDS = [
  { band: '0-2', decides: 'Parent and gifters (baby shower, annaprashan)', play: 'Short stages; safety and sensory first', lever: 'Age-staged boxes, gifting sets', examples: "LiLLBUD, Shumee, Panda's Box" },
  { band: '2-5', decides: 'Parent decides, child influences through characters', play: '1-3 months; screen-free learning valued', lever: 'Range depth, bundles, character series', examples: "Panda's Box, Playto Labs, Skillmatics" },
  { band: '5-8', decides: 'Child and parent together', play: 'Longer for kits; learning matters; school calendar', lever: 'Kits, collections, refills', examples: 'Smartivity, JackInTheBox, Skillmatics' },
  { band: '8-12', decides: 'Child leads; gifter pays', play: 'Collectibles and STEM; electronics', lever: 'Series, IP, upgrades', examples: 'Wiingy, Wippi, kids\' collectibles' },
];

/** Section 6: three plays scored 1-5 (judgement). */
export const PLAYS = [
  { key: 'A', name: 'Brand and IP-led', what: 'Own character or cultural IP, sold across 4 ages', scores: { market: 4, defensibility: 3, repeat: 4, path: 4, fit: 4 } },
  { key: 'B', name: 'Distribution-led', what: 'Manufacturer plus distributors, like Aditi Toys: 180+ distributors, 15,000+ stores', scores: { market: 4, defensibility: 2, repeat: 2, path: 3, fit: 2 } },
  { key: 'C', name: 'Learning-led product system', what: 'Hero learning product that grows into a range with refills and age ladders', scores: { market: 3, defensibility: 4, repeat: 4, path: 4, fit: 5 } },
];
export const PLAY_CRITERIA = [
  { key: 'market', label: 'Market size' }, { key: 'defensibility', label: 'Defensibility' }, { key: 'repeat', label: 'Repeat' },
  { key: 'path', label: 'Path to Rs 500 cr' }, { key: 'fit', label: 'Fit with Sauce' },
] as const;

export const LEAPFROG = [
  { head: 'The arc', body: 'Founded in 1995 by a father trying to teach his son to read, LeapFrog had sales of about $3 million that year, launched the LeapPad in 1999 and passed $300 million in 2001. A hero learning pad pulled a content ecosystem of books and cartridges behind it (reported).' },
  { head: 'The cost of standing still', body: 'VTech bought it in 2016 for about $72 million after sales had fallen to about $145 million with a $124 million net loss in a recent year (reported). The lesson is to keep renewing the system, not to avoid the category.' },
  { head: 'Hard to replicate, but the shape fits India', body: 'A hero learning product that expands into a range is what PlayShifu (about Rs 110 cr, about half in the US), Skillmatics (about Rs 103 cr) and Smartivity (Rs 52.7 cr) attempt at accessible prices. None has reached the Rs 500 cr bar, which is the white space.' },
];

export const GTM = {
  marketing: [
    "Panda's Box pattern: a child-creator reel with its Krishna plush passed 1M views; a sitewide 50% sale marked 50K followers; orders rose 20% in a month; a WhatsApp channel and occasion-based gifting pages (birthday, newborn, baby shower, annaprashan) bring buyers back.",
    'Paid ads, disciplined: Legend of Toys hires a growth marketer to run Meta and Google with weekly ROAS and CAC targets. Lovevery uses parent-staffed in-house social and creators who show a child trying an activity; KiwiCo raised its Meta budget and used Reels.',
  ],
  sequence: [
    { stage: 'Months 0-6', channel: 'Own site, Amazon and Flipkart, quick commerce in two or three metros', evidence: 'Skillmatics and Panda\'s Box start here; Gubbachhi gets about 80% of revenue from its own site; Funskool: e-commerce about 40% of revenue, half of it quick commerce.' },
    { stage: 'Months 6-18', channel: 'FirstCry and a few premium shelves (Hamleys-type)', evidence: 'FirstCry has 1,190 stores, offline is 22% of its India sales; Rabitat runs six small units inside Hamleys (company claim); Ariro is in 43 Hamleys stores.' },
    { stage: '18 months on', channel: 'Metro distributors, then tier-2 general trade', evidence: 'Aditi reaches 15,000+ stores through 180+ distributors; Funskool general trade is 40-45% of sales; Kalakaram is in 350+ stores.' },
  ],
  avoid: [
    'The local Rs 19-300 shelf: wholesalers in Delhi, Ludhiana, Surat and Ahmedabad set the price. A branded learning toy must justify its price on learning, safety and design.',
    'The factory: contract makers such as Mirana (4,000+ stores), Bidso (30+ brands, margins above 20%), Electrobotic, OK Play and Aequs already build for FirstCry, Flipkart, Amazon and Hasbro. Rent that capacity with low minimum orders, and keep the design.',
  ],
};

export const SIX_TESTS = [
  { test: 'Founder-market fit', pass: 'A parent, ex-operator or second-time founder with design, supply chain and brand experience.' },
  { test: 'Differentiated hero product', pass: 'Own design, moulds and IP; BIS-certified; a clear learning outcome parents can state.' },
  { test: 'Brand, not trader', pass: 'Majority of sales through own channels and marketplaces under its own brand; branded search growing; own design.' },
  { test: 'System economics', pass: 'At least 2 orders per customer in 24 months through kits, refills or age ladders.' },
  { test: 'Margin and payback', pass: 'Gross margin above 50%; contribution payback on acquisition cost within 12 months.' },
  { test: 'India-first', pass: 'Most revenue from India; overseas a later option, not the plan on day one.' },
];

export const CONSOLIDATION = [
  { path: 'Brand portfolio', what: 'Category-led brands that share design, certification and channels, with learning-led play systems at the core.', evidence: 'Spin Master added Melissa & Doug to widen its preschool portfolio; Funskool brings Hasbro and other global brands to India.', read: 'The Sauce-shaped path: back one leader, then add adjacent age bands.' },
  { path: 'Supply-side', what: 'A maker adds product development and brand: manufacturing plus distribution plus design.', evidence: 'KV Toys India bought 50% of STEM toy maker Play Panda; Aditi (Rs 100 cr+, 180+ distributors) is a distribution-led maker.', read: 'Natural acquirers and partners, not targets for Sauce\'s margin profile.' },
  { path: 'Platform and retail', what: 'A retailer or marketplace owner adds brands.', evidence: 'Reliance bought Hamleys ($88.5M, 2019); FirstCry\'s parent Brainbees (listed) buys brands through Globalbees.', read: 'Exit route and shelf, with a private-label risk.' },
];
export const DEALS = [
  { deal: 'Melissa & Doug (Spin Master)', value: '$950M on about $489M sales', multiple: 1.9 as number | null, note: 'early-childhood wooden toys' },
  { deal: 'Imagimake (Pidilite minority)', value: 'Rs 34 cr (US$4 m) for up to 26.15%; valuation not disclosed, so no multiple is shown (V3 removed the Rs 130 cr inference)', multiple: null as number | null, note: 'valuation undisclosed' },
  { deal: 'LeapFrog (VTech, 2016)', value: '$72M after sales fell', multiple: 0.5, note: 'distressed' },
];

export const PROOF_PACK = {
  ranOn: '30 Nov 2026',
  method: 'Meta Ad Library (India, active ads), Google Trends (India, web search, 12 months), Blinkit web (one pincode). Not done: Zepto, Instamart, other cities. Ad counts include duplicate creatives and show activity, not spend; oldest dates come from the loaded sample. Trends shows relative interest only.',
  rows: [
    { brand: "Panda's Box", ads: '~270 active ads on the main Page, plus a second Page and creator partnerships; oldest sampled 3 Dec 2025. Hooks: "Loved by 1.5 Lakh+ families", Shark Tank, flat 50% off.', trends: 'Near zero. 108.7K Instagram followers (50K in May 2025).', blinkit: 'Listed: mantra plush 802 (MRP 1,099), aarti bell 299. 0 of 5 generic queries.' },
    { brand: 'LiLLBUD', ads: '10 active ads, all started 27 Nov 2026. Hook: BIS-certified teether 499 (was 1,199), "trusted by 50,000+ families". Also sold via Kiddo and OZi.', trends: 'Small; one spike around its June 2026 funding news. 34.7K Instagram followers.', blinkit: 'Listed: teether 399 (MRP 1,199), rattles 299. 0 of 5 generic queries.' },
    { brand: 'Gubbachhi', ads: '~37 active ads incl. 5+ creator partnerships; oldest sampled 18 Sep 2026. Hooks: buy 3 get 15% off, BIS-certified, plastic-free; stamp and stencil art kits.', trends: 'Near zero.', blinkit: 'Not listed. 0 of 5.' },
    { brand: 'Smartivity', ads: '17 own ads (oldest 21 Sep 2026) plus 8 Amazon festive ads for its Marble City kit. Hook: "award-winning STEM toys, screen-free".', trends: 'About 29 vs Skillmatics 43: two-thirds of the benchmark.', blinkit: 'Listed with many SKUs; 3 of 5 queries, rank 6 for "learning toys".' },
    { brand: 'Wippi', ads: '44 active ads, oldest 30 Sep 2026. Hooks: "You\'re not a bad parent if the iPad came out today", AI tutor, Mahabharat stories.', trends: 'Highest of the four early brands but small; spikes Aug-Sep 2026 may include other searches.', blinkit: 'Not listed. 0 of 5.' },
  ],
};

export type Severity = 'high' | 'medium' | 'low';
export const RISKS: Array<{ id: number; risk: string; evidence: string; fix: string; likelihood: 1 | 2 | 3; impact: 1 | 2 | 3 }> = [
  { id: 1, risk: 'India demand is thin', evidence: 'Best brands earn most revenue abroad: Skillmatics 87%, PlayShifu ~75%, Smartivity ~40%; India revenue is 27-86 cr where known.', fix: 'India-first gate; test the 300-1,000 band.', likelihood: 3, impact: 3 },
  { id: 2, risk: 'Repeat never shows up', evidence: 'Toys are played with for 1-2 months; at one order per customer LTV:CAC is about 0.7.', fix: 'Kits and refills; red flag below 1.5 orders in 12 months.', likelihood: 3, impact: 3 },
  { id: 3, risk: 'Discounts squeeze margin', evidence: "Quick commerce takes 15-28%; Panda's Box runs flat 50% off; LiLLBUD's teether sells at 399-499 on a 1,199 MRP.", fix: 'Check contribution by channel; gifting packs at 300-1,000.', likelihood: 3, impact: 2 },
  { id: 4, risk: 'Copycats and private label', evidence: "The same makers build FirstCry and Flipkart labels; FirstCry's own brands are over 58% of its India sales.", fix: 'Own design, BIS, character IP.', likelihood: 2, impact: 3 },
  { id: 5, risk: 'Numbers are softer than they look', evidence: 'Valuations undisclosed; revenues stated; branded search near zero for four of five brands.', fix: 'Verify all five on filings before a term sheet.', likelihood: 3, impact: 2 },
  { id: 6, risk: 'Market only tracks the economy', evidence: 'Toys grow 9.5% vs 10.5% household spending; size estimates run $1.7-6.5 bn.', fix: 'Underwrite the base case; 60,000-99,000 cr is upside.', likelihood: 2, impact: 2 },
  { id: 7, risk: 'Exit multiples compress', evidence: 'Disclosed deals found: Melissa & Doug about 1.9x sales; LeapFrog 0.5x. Imagimake valuation is undisclosed.', fix: 'Underwrite at 1.5x; keep follow-on discipline.', likelihood: 2, impact: 2 },
];

export const FIRST_MOVE = {
  headline: "Run diligence on Smartivity and Panda's Box; watch the other three",
  why: "V3 supersedes the earlier 'Panda's Box first' call. The revised 7-criterion model puts Smartivity first (76, range 65-81): the strongest revenue quality, but the later-stage case (Rs 52.7 cr revenue, profitable, about 40% exports, domestic about Rs 31.6 cr). The original priority index and a 87%-of-draws Monte Carlo kept Panda's Box first. The two methods disagree, so both are diligence targets. Gubbachhi, LiLLBUD and Wippi go on a watchlist. No cheque before the gates below are met.",
  terms: "LiLLBUD closed Rs 6 cr in June 2026, so Sauce's entry there is its next round. Illustrative terms for Panda's Box: Rs 4-5 cr at about Rs 60 cr post-money (about 8%). The run rate is founder-stated, and flat 50% off plus near-zero branded search mean demand is partly bought, so weeks 2 and 3 test the run rate and full-price repeat.",
  dataRequest: [
    'Monthly revenue by channel for 12 months: site, Amazon, quick commerce',
    'Orders per customer at 30, 90 and 180 days',
    'Gross margin by SKU and the share of sales from the top three SKUs',
    'Acquisition cost by channel, paid vs organic',
    'BIS certificates and trademark filings',
    'Cap table and any investor conversations',
  ],
  note: 'No company has been approached; this is the plan that would be run.',
};

export const RIGHT_TO_WIN = [
  { company: 'LiLLBUD', domain: 'Infant sensory and early learning, 0-3', beat: 'Baby gift sets (Chicco, Mee Mee, MomsHome) and generic teethers on the Blinkit baby-gift shelf', win: 'A BIS-certified silicone hero (teether 399-499) and a range ladder: teether, rattle, stroller toy, board books, wooden pretend play. On its own site, Blinkit, Kiddo and OZi.', erode: 'Discount reliance (499 on a 1,199 MRP) and near-zero branded search.', moat: { Hero: 2, Learning: 1, IP: 0, Repeat: 1, Traction: 0, Search: 0 } },
  { company: "Panda's Box", domain: 'Culturally rooted learning, 0-6', beat: 'Generic plush and devotional toys; rivals for mantra-chanting plush not yet mapped', win: 'Owned cultural characters (Ganesha, Krishna, Shiva, Hanuman, Lakshmi) in a mantra-chanting format, plus the strongest community: 108.7K Instagram followers, creator partnerships, a 1M+ view reel.', erode: 'A cheap look-alike mantra plush, flat 50% off sales, and no BIS evidence found.', moat: { Hero: 2, Learning: 1, IP: 2, Repeat: 1, Traction: 1, Search: 0 } },
  { company: 'Gubbachhi', domain: 'Heritage art and craft, 3 months-8 years', beat: 'Skillmatics and Funskool Handycrafts, which fill 20 of 53 results for "kids craft kit" on Blinkit', win: 'A folk-art design language (Madhubani, Jaipur block printing, India map) turned into editions and series: Stamp Art Christmas edition, four-theme stencil kits. BIS-certified in its ads.', erode: 'Not on quick commerce, revenue unverified, and Skillmatics\' scale in kits.', moat: { Hero: 1, Learning: 1, IP: 2, Repeat: 1, Traction: 0, Search: 0 } },
  { company: 'Smartivity', domain: 'STEM and DIY science kits, 6+', beat: 'Skillmatics (in all 5 queries), Funskool, Imagimake', win: 'Ten years of design, 100+ Indian patents and 7 US, six kits in the top 26 for "learning toys" on Blinkit, Amazon festive ads featuring its kit, and branded search at two-thirds of Skillmatics.', erode: "Skillmatics' reach (India product sales about Rs 58 cr, +87%, in the Indian entity filing; group figures are company claims), and a valuation that may sit near Rs 100 cr.", moat: { Hero: 2, Learning: 2, IP: 2, Repeat: 2, Traction: 1, Search: 2 } },
  { company: 'Wippi', domain: 'Screen-free AI companion for children', beat: 'Miko, PlayShifu and global AI toys (not yet mapped)', win: 'To be earned. Early signs: a clear parent message (screen-free), Indian content (Mahabharat stories) and 44 live ads, but no traction data, no quick-commerce listing and no certification found.', erode: 'No traction data, child-safety scrutiny, hardware cost and global entrants.', moat: { Hero: 1, Learning: 1, IP: 1, Repeat: 0, Traction: 0, Search: 0 } },
];

export const TOYS_SOURCES =
  "Sauce's thesis: sauce.vc, f4.fund, Inc42 (May 2025), Entrepreneur India, Manu Chandra and partner posts. Market and policy: MoSPI and PIB, IMARC, Expert Market Research, Grand View Research, KPMG India (2021), Upstox, Z47, RevenueBase, IndiaMART, Alibaba seller reports. Companies: company sites and newsletters, YourStory, Inc42, Entrackr, Indian Retailer, SEC filings (LeapFrog). Figures are as published by each source and were not independently audited; entries marked reported, inferred or illustrative carry that caveat.";

export const TOYS_LIMITS = [
  'Valuations are mostly not public. Only Ariro (Rs 25.2 cr, Tracxn) and Legend of Toys (about Rs 70 cr, Apr 2025) have a figure. Others are inferred from round size and need checking on MCA filings.',
  "Revenue is often founder-stated: Panda's Box, Gubbachhi, Jammbo and Legend of Toys rely on company claims; Smartivity's figure comes from a data aggregator.",
  'Playto Labs, Magic Crate, ClassMonitor and Wiingy came from older articles; it is unconfirmed they still operate.',
  'Scores are judgement, not a model. Change the weights if Sauce says what it values most.',
  "Conflict in the target: the call said Rs 500-1,000 cr revenue in 6-8 years; a WhatsApp message said a Rs 500-800 cr valuation in 5 years. This analysis assumes the call's revenue target.",
  'Primary research (parent survey and about 100 conversations) is not yet in; every consumer claim here is a hypothesis until it is.',
];
