import evalResultsData from '@/data/eval-results.json';
import { ThesisRadarApp } from '@/components/ThesisRadarApp';
import { getToysReferenceCaseSummary } from '@/lib/radar/toysReferenceCase';
import type { EvalReport } from '@/lib/radar/types';

export default async function HomePage() {
  const referenceCaseSummary = getToysReferenceCaseSummary();

  return (
    <ThesisRadarApp
      evalReport={evalResultsData as unknown as EvalReport}
      initialDiscovery={null}
      referenceCaseSummary={referenceCaseSummary}
    />
  );
}
