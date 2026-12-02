import evalResultsData from '@/data/eval-results.json';
import { ThesisRadarApp } from '@/components/ThesisRadarApp';
import type { EvalReport } from '@/lib/radar/types';

export default function HomePage() {
  return <ThesisRadarApp evalReport={evalResultsData as unknown as EvalReport} />;
}
