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
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#D4A373]">
            Institutional Research Library
          </span>
          <h1 className="font-display text-2xl font-bold text-[#F5EFE6] mt-0.5">
            Workspace Theses &amp; Isolated Reference Benchmark
          </h1>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs transition"
        >
          <Plus className="h-3.5 w-3.5" />
          New Autonomous Thesis
        </button>
      </div>

      {/* Section 1: Customer's Private Workspace Theses */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#2A241E] pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F5EFE6]">
              Your Workspace Theses ({orgTheses.length})
            </h2>
            <p className="text-xs text-[#857A6D]">
              Stored in normalized tenant-scoped database records — strictly isolated from reference cases.
            </p>
          </div>
        </div>

        {orgTheses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#332B23] bg-[#120F0D] p-8 text-center space-y-3">
            <div className="font-display text-sm font-semibold text-[#F5EFE6]">
              Your workspace research library is currently empty
            </div>
            <p className="text-xs text-[#857A6D] max-w-lg mx-auto">
              Generate an autonomous thesis for any industry (Pet Nutrition, Healthy Snacks, Functional Beverages, B2B Software) or clone the isolated Toys Reference Case below to experiment with live edits.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E07A5F] text-[#0E0C0A] font-semibold text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Create New Thesis
              </button>
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#211C17] border border-[#3A3128] text-xs text-[#F5EFE6]"
              >
                <Copy className="h-3.5 w-3.5 text-[#D4A373]" />
                Clone Reference Case
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orgTheses.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-xl bg-[#120F0D] border border-[#2A241E] hover:border-[#3D342B] transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#2EC4B6]/15 text-[#2EC4B6] font-mono text-[10px] uppercase">
                      {t.provenance} · v{t.version}
                    </span>
                    <span className="font-mono text-[10px] text-[#857A6D]">{t.preparedDate}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#F5EFE6]">{t.title}</h3>
                  <p className="text-xs text-[#B8ADA0] line-clamp-2">{t.subtitle}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-center text-[11px]">
                  <div className="p-2 rounded-lg bg-[#191512] border border-[#26201B]">
                    <div className="text-[9px] text-[#857A6D] uppercase">Base SOM</div>
                    <div className="font-bold text-[#2EC4B6]">{t.currencySymbol}{t.somBaseRevenue}{t.unitLabel}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#191512] border border-[#26201B]">
                    <div className="text-[9px] text-[#857A6D] uppercase">Exp MOIC</div>
                    <div className="font-bold text-[#E07A5F]">{t.expectedMoic.toFixed(2)}x</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#191512] border border-[#26201B]">
                    <div className="text-[9px] text-[#857A6D] uppercase">Universe</div>
                    <div className="font-bold text-[#F5EFE6]">{t.companiesCount} cos</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#26201B]">
                  <button
                    type="button"
                    onClick={() => onOpenThesis(t.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E07A5F] text-[#0E0C0A] font-semibold text-xs"
                  >
                    Open Interactive Reader
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThesis(t.id)}
                    className="p-1.5 rounded-lg text-[#857A6D] hover:text-[#E63946] hover:bg-[#1E1314]"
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
      <section className="espresso-card rounded-2xl p-5 sm:p-6 border-[#D4A373]/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A241E] pb-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#D4A373]">
              Isolated Authorised Sample Research Case
            </span>
            <h2 className="font-display text-lg font-bold text-[#F5EFE6] mt-0.5">
              {referenceCase.title}
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#D4A373]/15 border border-[#D4A373]/40 font-mono text-[10px] text-[#D4A373]">
            {referenceCase.provenance}
          </span>
        </div>

        <p className="text-xs text-[#B8ADA0] leading-relaxed">
          {referenceCase.provenanceDisclaimer}
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenThesis(referenceCase.id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-xs"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Open Full 25-Section Reader
          </button>
          <button
            type="button"
            disabled={isCloningRef}
            onClick={onCloneReference}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#211C17] border border-[#3A3128] text-xs font-medium text-[#F5EFE6]"
          >
            <Copy className="h-3.5 w-3.5 text-[#D4A373]" />
            {isCloningRef ? 'Cloning...' : 'Clone Editable Copy to Workspace'}
          </button>
        </div>
      </section>
    </div>
  );
}
