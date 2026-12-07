import React, { Suspense } from 'react';
import evalResultsData from '@/data/eval-results.json';
import { ThesisRadarApp } from '@/components/ThesisRadarApp';
import { getToysReferenceCaseSummary } from '@/lib/radar/toysReferenceCase';
import type { EvalReport } from '@/lib/radar/types';

export default async function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const referenceCaseSummary = getToysReferenceCaseSummary();

  return (
    <>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center text-xs font-mono text-[#71717A]">
            Loading ThesisRadar workspace...
          </div>
        }
      >
        <ThesisRadarApp
          evalReport={evalResultsData as unknown as EvalReport}
          initialDiscovery={null}
          referenceCaseSummary={referenceCaseSummary}
        />
      </Suspense>
      {children}
    </>
  );
}
