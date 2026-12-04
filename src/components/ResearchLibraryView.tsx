'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Copy, Library, Loader2, Plus, Scale, Trash2 } from 'lucide-react';
import type { ThesisSummaryCard } from './HomeWorkspaceView';
import { ThesisCompareView } from './ThesisCompareView';

export type LibraryMode = 'saved' | 'compare';

interface ResearchLibraryViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onDeleteThesis: (id: string) => void;
  onCreateNew: () => void;
  initialMode?: LibraryMode;
  onModeChange?: (mode: LibraryMode) => void;
}

export function ResearchLibraryView({
  orgTheses,
  referenceCase,
  isCloningRef,
  onOpenThesis,
  onCloneReference,
  onDeleteThesis,
  onCreateNew,
  initialMode = 'saved',
  onModeChange,
}: ResearchLibraryViewProps) {
  const [mode, setMode] = useState<LibraryMode>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  function handleSwitchMode(next: LibraryMode) {
    setMode(next);
    onModeChange?.(next);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Institutional Research Library
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] mt-0.5">
            {mode === 'compare'
              ? 'Side-by-Side Investment Thesis Comparison'
              : 'Workspace Theses & Reference Benchmark'}
          </h1>
        </div>

        {!onModeChange && (
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center p-1 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]"
              role="tablist"
              aria-label="Library view mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'saved'}
                onClick={() => handleSwitchMode('saved')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                  mode === 'saved'
                    ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm border border-[#E5E7EB]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Library className="h-3.5 w-3.5" />
                Saved Theses ({orgTheses.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'compare'}
                onClick={() => handleSwitchMode('compare')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                  mode === 'compare'
                    ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm border border-[#E5E7EB]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                Compare Side-by-Side
              </button>
            </div>

            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs transition shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              New Thesis
            </button>
          </div>
        )}
      </div>

      {mode === 'compare' ? (
        <ThesisCompareView
          orgTheses={orgTheses}
          referenceCase={referenceCase}
          isCloningRef={isCloningRef}
          onOpenThesis={onOpenThesis}
          onCloneReference={onCloneReference}
          onCreateNew={onCreateNew}
        />
      ) : (
        <div className="space-y-6">
          {/* Section 1: Customer's Private Workspace Theses */}
          <section className="rounded-2xl bg-white border border-[#E5E7EB] p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Your Workspace Theses ({orgTheses.length})
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Stored in normalized tenant-scoped database records — strictly isolated from reference cases.
                </p>
              </div>
              {orgTheses.length >= 1 && (
                <button
                  type="button"
                  onClick={() => handleSwitchMode('compare')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8]/[0.07] hover:bg-[#1D4ED8]/[0.12] border border-[#1D4ED8]/20 text-xs font-semibold text-[#1D4ED8] transition"
                >
                  <Scale className="h-3.5 w-3.5" />
                  Compare Against Reference
                </button>
              )}
            </div>

            {orgTheses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-8 text-center space-y-3">
                <div className="font-display text-sm font-semibold text-[#0F172A]">
                  Your workspace research library is currently empty
                </div>
                <p className="text-xs text-[#64748B] max-w-lg mx-auto leading-relaxed">
                  Generate an autonomous thesis for any industry or clone the isolated Reference Study below to test custom assumptions and side-by-side comparisons.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onCreateNew}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create New Thesis
                  </button>
                  <button
                    type="button"
                    disabled={isCloningRef}
                    onClick={onCloneReference}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition"
                  >
                    {isCloningRef ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    )}
                    Clone Reference Study
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {orgTheses.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#CBD5E1] transition flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#0F766E]/10 border border-[#0F766E]/25 text-[#0F766E] font-mono text-[10px] font-medium uppercase">
                          {t.provenance} · v{t.version}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B]">{t.preparedDate}</span>
                      </div>
                      <h3 className="font-display text-sm font-semibold text-[#0F172A]">{t.title}</h3>
                      <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">{t.subtitle}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono text-center text-xs">
                      <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB]">
                        <div className="text-[10px] text-[#64748B] uppercase">Base SOM</div>
                        <div className="font-semibold text-[#0F766E] tabular-nums mt-0.5">
                          {t.somBaseRevenue > 0
                            ? `${t.currencySymbol}${t.somBaseRevenue.toLocaleString()}${t.unitLabel}`
                            : 'unknown'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB]">
                        <div className="text-[10px] text-[#64748B] uppercase">Exp MOIC</div>
                        <div className="font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                          {t.expectedMoic.toFixed(2)}x
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB]">
                        <div className="text-[10px] text-[#64748B] uppercase">Universe</div>
                        <div className="font-semibold text-[#0F172A] tabular-nums mt-0.5">
                          {t.companiesCount} cos
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E5E7EB]">
                      <button
                        type="button"
                        onClick={() => onOpenThesis(t.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs transition"
                      >
                        Open Reader
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteThesis(t.id)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 transition"
                        title="Delete workspace thesis"
                        aria-label={`Delete ${t.title}`}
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
          <section className="rounded-2xl bg-white border border-[#E5E7EB] p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3.5">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#B45309] font-medium">
                  Isolated Reference Study
                </span>
                <h2 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
                  {referenceCase.title}
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#B45309]/10 border border-[#B45309]/25 font-mono text-[11px] font-medium text-[#B45309]">
                {referenceCase.provenance}
              </span>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              {referenceCase.provenanceDisclaimer}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-semibold text-xs transition"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Open Full 25-Section Reader
              </button>
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition disabled:opacity-60"
              >
                {isCloningRef ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />
                )}
                {isCloningRef ? 'Cloning...' : 'Clone Editable Copy to Workspace'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
