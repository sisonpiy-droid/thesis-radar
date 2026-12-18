// "Match me": rank pockets by opportunity times how well a team can actually build them.
// Everything here is a transparent heuristic, shown to the user with its parts. Opportunity comes from the sourced scores;
// fit compares the team's skills and weeks with what each kind of product typically needs (analyst guidance, not sourced).
import type { Pocket } from '../demandGaps';

export const SKILLS = ['Android or iOS development', 'Web development', 'AI and LLM tools', 'Data and analysis', 'Design and branding', 'Sales and marketing', 'Sourcing and operations', 'Regional-language content'] as const;
export type Skill = (typeof SKILLS)[number];
export interface Profile { skills: Skill[]; weeks: number; teamSize: number }
export type Kind = 'brands' | 'mobile' | 'smb';

const NEEDS: Record<Kind, { skills: Skill[]; weeks: number; label: string }> = {
  brands: { skills: ['Sourcing and operations', 'Design and branding', 'Sales and marketing'], weeks: 10, label: 'a physical product brand' },
  mobile: { skills: ['Android or iOS development', 'Design and branding', 'Data and analysis'], weeks: 8, label: 'a mobile app' },
  smb: { skills: ['AI and LLM tools', 'Web development', 'Sales and marketing'], weeks: 6, label: 'an AI tool for businesses' },
};

/** Custom research has no fixed vertical, so read the pocket's own words. */
export function kindOf(p: Pick<Pocket, 'vertical' | 'title' | 'statement'>): Kind {
  if (p.vertical === 'consumer-brands') return 'brands';
  if (p.vertical === 'consumer-mobile') return 'mobile';
  if (p.vertical === 'smb-ai') return 'smb';
  const t = `${p.title} ${p.statement}`.toLowerCase();
  if (/\b(business|smb|msme|merchant|clinic|retailer|accounting|payroll|crm|workflow)\b/.test(t)) return 'smb';
  if (/\b(app|apps|mobile|android|ios|platform|swipe|software|online)\b/.test(t)) return 'mobile';
  return 'brands';
}

const SUPPLY_FACTOR = { open: 1, contested: 0.6, crowded: 0.25 } as const;
const CONF_FACTOR = { high: 1, medium: 0.8, low: 0.5 } as const;

export function opportunity(p: Pocket) {
  const demand = (p.demand ?? 0) / 100;
  const supplyFactor = SUPPLY_FACTOR[p.crowding];
  const confFactor = CONF_FACTOR[p.confidence];
  return { score: demand * supplyFactor * confFactor, demand, supplyFactor, confFactor };
}

export function fit(p: Pocket, prof: Profile) {
  const need = NEEDS[kindOf(p)];
  const hit = need.skills.filter((s) => prof.skills.includes(s));
  const miss = need.skills.filter((s) => !prof.skills.includes(s));
  const skillShare = hit.length / need.skills.length;
  const effWeeks = prof.weeks * (prof.teamSize >= 4 ? 1.5 : prof.teamSize >= 2 ? 1.25 : 1);
  const timeFit = Math.min(1, effWeeks / need.weeks);
  return { score: 0.7 * skillShare + 0.3 * timeFit, hit, miss, timeFit, needWeeks: need.weeks, label: need.label };
}

export function matchPockets(pockets: Pocket[], prof: Profile) {
  return pockets.filter((p) => p.demand !== null).map((p) => {
    const o = opportunity(p); const f = fit(p, prof);
    return { p, o, f, total: Math.round(o.score * f.score * 100) };
  }).sort((a, b) => b.total - a.total);
}
