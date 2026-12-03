'use client';

import React from 'react';
import { ArrowRight, BookOpen, Copy, Plus, Trash2 } from 'lucide-react';
import type { ThesisSummaryCard } from './HomeWorkspaceView';

interface ResearchLibraryViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onDeleteThesis: (id: string) => void;
  onCreateNew: () => void;
}

export function ResearchLibraryView({
  orgTheses,
  referenceCase,
  isCloningRef,
  onOpenThesis,
  onCloneReference,
  onDeleteThesis,
  onCreateNew,
}: ResearchLibraryViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A12]">
            Institutional Research Library
          </span>
          <h1 className="font-display text-2xl font-bold text-[#14171A] mt-0.5">
            Workspace Theses &amp; Isolated Reference Benchmark
          </h1>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs transition"
        >
          <Plus className="h-3.5 w-3.5" />
          New Autonomous Thesis
        </button>
      </div>

      {/* Section 1: Customer's Private Workspace Theses */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#BECEC6] pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Your Workspace Theses ({orgTheses.length})
            </h2>
            <p className="text-xs text-[#626A66]">
              Stored in normalized tenant-scoped database records — strictly isolated from reference cases.
            </p>
          </div>
        </div>

        {orgTheses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#B3C6BC] bg-[#F6F4EE] p-8 text-center space-y-3">
            <div className="font-display text-sm font-semibold text-[#14171A]">
              Your workspace research library is currently empty
            </div>
            <p className="text-xs text-[#626A66] max-w-lg mx-auto">
              Generate an autonomous thesis for any industry (Pet Nutrition, Healthy Snacks, Functional Beverages, B2B Software) or clone the isolated Toys Reference Case below to experiment with live edits.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] text-[#E4EAE7] font-semibold text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Create New Thesis
              </button>
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DFE6E2] border border-[#A5B9AF] text-xs text-[#14171A]"
              >
                <Copy className="h-3.5 w-3.5 text-[#8A5A12]" />
                Clone Reference Case
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orgTheses.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-xl bg-[#F6F4EE] border border-[#BECEC6] hover:border-[#9EB2A8] transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#17694A]/15 text-[#17694A] font-mono text-[10px] uppercase">
                      {t.provenance} · v{t.version}
                    </span>
                    <span className="font-mono text-[10px] text-[#626A66]">{t.preparedDate}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#14171A]">{t.title}</h3>
                  <p className="text-xs text-[#3F4542] line-clamp-2">{t.subtitle}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-center text-[11px]">
                  <div className="p-2 rounded-lg bg-[#EAEFEC] border border-[#D7E1DC]">
                    <div className="text-[9px] text-[#626A66] uppercase">Base SOM</div>
                    <div className="font-bold text-[#17694A]">{t.currencySymbol}{t.somBaseRevenue}{t.unitLabel}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#EAEFEC] border border-[#D7E1DC]">
                    <div className="text-[9px] text-[#626A66] uppercase">Exp MOIC</div>
                    <div className="font-bold text-[#D93A0F]">{t.expectedMoic.toFixed(2)}x</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#EAEFEC] border border-[#D7E1DC]">
                    <div className="text-[9px] text-[#626A66] uppercase">Universe</div>
                    <div className="font-bold text-[#14171A]">{t.companiesCount} cos</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7E1DC]">
                  <button
                    type="button"
                    onClick={() => onOpenThesis(t.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D93A0F] text-[#E4EAE7] font-semibold text-xs"
                  >
                    Open Interactive Reader
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThesis(t.id)}
                    className="p-1.5 rounded-lg text-[#626A66] hover:text-[#B3122A] hover:bg-[#F6E4E4]"
                    title="Delete workspace thesis"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Isolated Reference Case Shelf */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 border-[#8A5A12]/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BECEC6] pb-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A12]">
              Isolated Authorised Sample Research Case
            </span>
            <h2 className="font-display text-lg font-bold text-[#14171A] mt-0.5">
              {referenceCase.title}
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#8A5A12]/15 border border-[#8A5A12]/40 font-mono text-[10px] text-[#8A5A12]">
            {referenceCase.provenance}
          </span>
        </div>

        <p className="text-xs text-[#3F4542] leading-relaxed">
          {referenceCase.provenanceDisclaimer}
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenThesis(referenceCase.id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Open Full 25-Section Reader
          </button>
          <button
            type="button"
            disabled={isCloningRef}
            onClick={onCloneReference}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DFE6E2] border border-[#A5B9AF] text-xs font-medium text-[#14171A]"
          >
            <Copy className="h-3.5 w-3.5 text-[#8A5A12]" />
            {isCloningRef ? 'Cloning...' : 'Clone Editable Copy to Workspace'}
          </button>
        </div>
      </section>
    </div>
  );
}
