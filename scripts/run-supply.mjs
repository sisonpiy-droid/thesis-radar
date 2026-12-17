// Adds the verified supply scan to every Demand Gaps pocket. Run from the repo root:
//   node --env-file=.env.local --import tsx scripts/run-supply.mjs [snapshotKey]
// Uses ~2 Tavily credits per pocket. Writes src/lib/radar/demand/snapshots/supply.json (merged by key).
import fs from 'node:fs';
import { scanSupply } from '../src/lib/radar/demand/supply.ts';
const FILES = {
  'brands-a': 'src/lib/radar/demand/snapshots/brands-a.json', 'brands-b': 'src/lib/radar/demand/snapshots/brands-b.json',
  'mobile-a': 'src/lib/radar/demand/snapshots/mobile-a.json', 'mobile-b': 'src/lib/radar/demand/snapshots/mobile-b.json',
  'smb-a': 'src/lib/radar/demand/snapshots/smb-a.json', 'smb-b': 'src/lib/radar/demand/snapshots/smb-b.json',
  sports: 'src/lib/radar/sauce/sportsBrief.json', recovery: 'src/lib/radar/sauce/sportsDeep/recovery.json', participation: 'src/lib/radar/sauce/sportsDeep/participation.json',
};
const OUT = 'src/lib/radar/demand/snapshots/supply.json';
const all = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
for (const [key, file] of Object.entries(FILES)) {
  if (process.argv[2] && process.argv[2] !== key) continue;
  const t = Date.now();
  const brief = JSON.parse(fs.readFileSync(file, 'utf8'));
  const pockets = brief.hypotheses.filter((h) => h.evidence.length > 0).map((h) => ({ id: h.id, title: h.title, statement: h.statement }));
  all[key] = await scanSupply(pockets);
  fs.writeFileSync(OUT, JSON.stringify(all));
  console.log(key, Date.now() - t, 'ms', Object.values(all[key]).map((v) => v.length).join(','));
}
console.log('ALL DONE');
