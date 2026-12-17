// Demand Gaps: an intelligence layer for pockets of underserved demand in three verticals.
//
// A pocket is one specific unmet need, tested as a hypothesis by the deep-research engine (sectorBrief.ts):
// every fact carries a verbatim quote verified against its source, and every score is computed in code.
// Two axes, both computed from verified evidence, decide whether a pocket is underserved:
//   demand  = engine composite for the pocket (0-100; >= 65 is the engine's own "supported" bar)
//   supply  = distinct named products or companies a source says already serve the pocket (verified quote each, see demand/supply.ts)
// Underserved = demand >= DEMAND_BAR and supply <= SUPPLY_BAR. Thresholds are shown in the UI and are not tuned per vertical.
import type { HypothesisResult, SectorBrief } from './sectorBrief';
import type { SupplyItem, SupplyMap } from './demand/supply';

export const DEMAND_BAR = 65;
export const SUPPLY_BAR = 3;

export type VerticalId = 'consumer-brands' | 'consumer-mobile' | 'smb-ai' | 'custom';

export interface DemandRun { id: string; label: string; industry: string; brief: string }
export interface Vertical {
  id: VerticalId; name: string; scope: string; who: string;
  /** Guidance for student builders; analyst notes, not sourced findings. */
  build: { skills: string; firstVersion: string; firstUsers: string };
  runs: DemandRun[];
}

const ASK = 'A pocket is a specific need that many people state or act on, where existing products are few, weak, overpriced or poorly rated. Test each hypothesis for and against, and name the companies or products already serving it.';

export const VERTICALS: Vertical[] = [
  { id: 'consumer-brands', name: 'Consumer brands', scope: 'D2C and B2C physical brands in India', who: 'Founders and students who can source, brand and sell a product',
    build: { skills: 'Sourcing, brand and packaging design, marketplace and Instagram selling, basic unit economics', firstVersion: 'A small batch of one product sold through one marketplace or WhatsApp, 6 to 10 weeks', firstUsers: 'Pre-orders from 30 to 50 people in a single college, hostel or neighbourhood group' },
    runs: [
      { id: 'brands-a', label: 'Personal care, home and food', industry: 'Direct-to-consumer brands in India: personal care and beauty, home and kitchen, food and beverage', brief: `Find pockets of underserved demand for consumer brands in India. ${ASK} Hypotheses: (1) Products designed for Indian skin, hair and climate are underserved relative to imported global brands. (2) Home and kitchen products for small Indian apartments and Indian cooking are underserved. (3) Healthy everyday food and snacks at mass-market prices are underserved. (4) Refill, subscription and bulk formats are underserved in repeat-purchase categories. (5) Tier-2 and tier-3 city consumers are underserved by brands built for metros.` },
      { id: 'brands-b', label: 'Baby, pets, wellness and elder care', industry: 'Consumer brands in India: baby and kids, pet care, wellness and elder care', brief: `Find pockets of underserved demand for consumer brands in India. ${ASK} Hypotheses: (1) Parents of young children lack trusted, safe, affordable products. (2) Pet owners are underserved beyond food, in grooming, health and accessories. (3) Products for ageing parents and elder care at home are underserved. (4) Women's health and wellness products beyond menstrual care are underserved. (5) Men's grooming and wellness is underserved outside shaving and beard care.` },
    ] },
  { id: 'consumer-mobile', name: 'Consumer mobile', scope: 'Apps and mobile-first products for people in India', who: 'Students who can build and ship an Android or web-app MVP',
    build: { skills: 'Android or Flutter or React Native, simple backend, UX research, regional-language content', firstVersion: 'A single-feature app or WhatsApp flow, 4 to 8 weeks', firstUsers: 'A 50-person beta from one campus or community, measured by week-2 retention' },
    runs: [
      { id: 'mobile-a', label: 'Education, health, money and family', industry: 'Consumer mobile apps in India: education, mental health, personal finance and family', brief: `Find pockets of underserved demand in consumer mobile apps in India. ${ASK} Hypotheses: (1) Learning apps for regional-language students and skill-seekers beyond exam preparation are underserved. (2) Mental health and wellbeing apps in Indian languages at low prices are underserved. (3) Savings and money tools for first-time earners and gig workers are underserved. (4) Apps for family coordination such as caregiving, children and elders are underserved. (5) Apps that work well on low-end Android phones and low data are underserved.` },
      { id: 'mobile-b', label: 'Local services, creators, commerce and teens', industry: 'Consumer mobile apps in India: local services, creator tools, social commerce and teen safety', brief: `Find pockets of underserved demand in consumer mobile apps in India. ${ASK} Hypotheses: (1) Trusted local services discovery in tier-2 and tier-3 cities is underserved. (2) Tools for vernacular short-video creators are underserved. (3) Social commerce tools for small sellers who sell on WhatsApp and Instagram are underserved. (4) Entertainment and games for women and older users are underserved. (5) Safe, age-appropriate apps for teenagers are underserved.` },
    ] },
  { id: 'smb-ai', name: 'SMB AI', scope: 'AI tools for small and medium businesses in India', who: 'Students who can wire an LLM into a real workflow',
    build: { skills: 'LLM APIs, WhatsApp or email integration, spreadsheets and accounting basics, talking to shop owners', firstVersion: 'One workflow automated end to end for one business, 3 to 6 weeks', firstUsers: 'Three local businesses using it free for a month, measured by hours saved' },
    runs: [
      { id: 'smb-a', label: 'Back office', industry: 'AI tools for small and medium businesses in India: accounting, payroll, inventory and documents', brief: `Find pockets of underserved demand for AI among small and medium businesses in India. ${ASK} Hypotheses: (1) Accounts, GST filing and invoice reconciliation are underserved by affordable AI. (2) Payroll, HR and compliance for firms under 50 people are underserved. (3) Inventory and demand forecasting for small retailers are underserved. (4) Reading and filing documents such as bills and contracts in Indian languages is underserved. (5) Payment collection and credit follow-up are underserved.` },
      { id: 'smb-b', label: 'Customer-facing', industry: 'AI tools for small and medium businesses in India: customer support, marketing, leads and voice', brief: `Find pockets of underserved demand for AI among small and medium businesses in India. ${ASK} Hypotheses: (1) Customer support and selling over WhatsApp in Indian languages is underserved. (2) Marketing content and ads for businesses without an agency are underserved. (3) Lead follow-up for service businesses such as clinics, schools and coaching centres is underserved. (4) Reviews and online reputation management for local businesses is underserved. (5) Voice agents for phone bookings and enquiries are underserved.` },
    ] },
];

export interface Pocket {
  id: string; vertical: VerticalId; title: string; statement: string;
  demand: number | null; supply: number; supplyNames: string[]; supplyItems: SupplyItem[]; crowding: 'open' | 'contested' | 'crowded';
  supports: number; contradicts: number; sources: number;
  confidence: HypothesisResult['confidence']; verdict: HypothesisResult['verdict'];
  underserved: boolean; origin: string; hypothesis: HypothesisResult; brief: SectorBrief;
}

/** Turn a research run into pockets. Pure and deterministic: same brief in, same pockets out. */
export function pocketsFromBrief(brief: SectorBrief, vertical: VerticalId, origin: string, supply?: SupplyMap): Pocket[] {
  return brief.hypotheses.map((h) => {
    const supports = h.evidence.filter((e) => e.stance === 'supports').length;
    const contradicts = h.evidence.filter((e) => e.stance === 'contradicts').length;
    const scanned = supply?.[h.id];
    const supplyItems = scanned ?? [];
    const names = scanned ? scanned.map((i) => i.name) : h.companies;
    const n = new Set(names.map((x) => x.toLowerCase())).size;
    return {
      id: `${vertical}:${origin}:${h.id}`, vertical, title: h.title, statement: h.statement,
      demand: h.composite, supply: n, supplyNames: names, supplyItems, crowding: n <= SUPPLY_BAR ? 'open' : n >= 8 ? 'crowded' : 'contested', supports, contradicts, sources: h.distinctSources,
      confidence: h.confidence, verdict: h.verdict,
      underserved: h.composite !== null && h.composite >= DEMAND_BAR && n <= SUPPLY_BAR && h.confidence !== 'low',
      origin, hypothesis: h, brief,
    };
  });
}

export function rankPockets(p: Pocket[]): Pocket[] {
  return [...p].sort((a, b) => Number(b.underserved) - Number(a.underserved) || (b.demand ?? -1) - (a.demand ?? -1) || a.supply - b.supply);
}
