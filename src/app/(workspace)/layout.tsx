import React from 'react';
import evalResultsData from '@/data/eval-results.json';
import { ThesisRadarApp } from '@/components/ThesisRadarApp';
import { getToysReferenceCaseSummary } from '@/lib/radar/toysReferenceCase';
import type { EvalReport } from '@/lib/radar/types';

// Synchronous WorkspaceLayout keeps the workspace shell mounted across all static & dynamic
// routes (including /thesis/[id]) without stalling inside an outer layout Suspense boundary.
export default function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const referenceCaseSummary = getToysReferenceCaseSummary();

  return (
    <>
      <ThesisRadarApp
        evalReport={evalResultsData as unknown as EvalReport}
        initialDiscovery={null}
        referenceCaseSummary={referenceCaseSummary}
      />
      {children}
    </>
  );
}
