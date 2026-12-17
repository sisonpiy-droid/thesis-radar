// Refresh Demand Gaps research. Run from the repo root: node --env-file=.env.local --import tsx scripts/run-demand.mjs [runId]
// Uses ~45 Tavily credits per run. Writes src/lib/radar/demand/snapshots/<runId>.json
import fs from 'node:fs';
import { runSectorBrief } from '../src/lib/radar/sectorBrief.ts';
import { VERTICALS } from '../src/lib/radar/demandGaps.ts';
const only = process.argv[2];
for (const v of VERTICALS) for (const r of v.runs) {
  if (only && only !== r.id) continue;
  const t = Date.now();
  try {
    const out = await runSectorBrief({ industry: r.industry, geography: 'India', brief: r.brief });
    fs.writeFileSync(`./src/lib/radar/demand/snapshots/${r.id}.json`, JSON.stringify(out));
    console.log(r.id, 'ok', Date.now() - t, 'ms', JSON.stringify(out.stats), 'h', out.hypotheses.length, 'c', out.companies.length);
  } catch (e) { console.log(r.id, 'FAILED', String(e.message || e).slice(0, 200)); }
}
console.log('ALL DONE');
