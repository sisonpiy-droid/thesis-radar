// The dated research runs behind Demand Gaps. Each JSON was produced by scripts/run-demand.mjs (the platform's own
// research engine); nothing here is written by hand. Sports and fitness runs are reused as consumer-brand evidence.
import type { SectorBrief } from '../sectorBrief';
import { SPORTS_DEEP, loadSportsBrief } from '../sauce/sportsCase';
import { VERTICALS } from '../demandGaps';
import type { SupplyMap } from './supply';
import supplyAll from './snapshots/supply.json';

export interface Snapshot { id: string; vertical: string; run: string; brief: SectorBrief; supply: SupplyMap }

const FILES: Record<string, () => Promise<{ default: unknown }>> = {
  'brands-a': () => import('./snapshots/brands-a.json'),
  'brands-b': () => import('./snapshots/brands-b.json'),
  'mobile-a': () => import('./snapshots/mobile-a.json'),
  'mobile-b': () => import('./snapshots/mobile-b.json'),
  'smb-a': () => import('./snapshots/smb-a.json'),
  'smb-b': () => import('./snapshots/smb-b.json'),
};

const SUPPLY = supplyAll as unknown as Record<string, SupplyMap>;

export async function loadAllSnapshots(): Promise<Snapshot[]> {
  const out: Snapshot[] = [];
  for (const v of VERTICALS) for (const r of v.runs) out.push({ id: r.id, vertical: v.id, run: r.label, brief: (await FILES[r.id]()).default as SectorBrief, supply: SUPPLY[r.id] ?? {} });
  out.push({ id: 'sports', vertical: 'consumer-brands', run: 'Sports and fitness', brief: await loadSportsBrief(), supply: SUPPLY.sports ?? {} });
  out.push({ id: 'recovery', vertical: 'consumer-brands', run: 'Recovery and sleep', brief: await SPORTS_DEEP.recovery.load(), supply: SUPPLY.recovery ?? {} });
  out.push({ id: 'participation', vertical: 'consumer-brands', run: 'Running and participation', brief: await SPORTS_DEEP.participation.load(), supply: SUPPLY.participation ?? {} });
  return out;
}
