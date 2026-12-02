import evalResultsData from '@/data/eval-results.json';
import { ThesisRadarApp } from '@/components/ThesisRadarApp';
import { runDiscoveryPipeline } from '@/lib/radar/engine';
import { DEFAULT_MANDATE, STARTER_CANDIDATES } from '@/lib/radar/presets';
import type { EvalReport } from '@/lib/radar/types';

export default async function HomePage() {
  const initialDiscovery = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: STARTER_CANDIDATES,
    enableLiveHarvest: false,
  });

  return (
    <ThesisRadarApp
      evalReport={evalResultsData as unknown as EvalReport}
      initialDiscovery={initialDiscovery}
    />
  );
}
