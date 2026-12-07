'use client';

// Module 5 — IC Pack & Exports (Independent Investment Materials Studio)
// Generates, edits, versions and downloads real:
//   A. 1-Page Investment Pre-Read PDF
//   B. 10-Slide Investment Committee Presentation PPTX
//   C. Formula-Driven Financial Excel Workbook XLSX
// Assembles from persisted Thesis + Commercial Signals + Deal Intelligence + Financial Models
// OR standalone manual authoring, with persisted Export History.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Calculator,
  Clock,
  Download,
  FileOutput,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Presentation,
  Radio,
  Save,
} from 'lucide-react';
import type { IcPackRecord, IcPackSections } from '@/lib/modules/icPacks';
import type { DealRoomRecord } from '@/lib/modules/dealIntelligence';
import type { IcFinancialModelRecord } from '@/lib/modules/financialModelling';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';

interface IcPackExportsViewProps {
  launchContext?: CrossModuleLaunchContext;
  orgTheses: ThesisSummaryCard[];
  onNavigateModule: (
    target: 'reader' | 'commercial-signals' | 'deal-intelligence' | 'financial-modelling',
    ctx: CrossModuleLaunchContext
  ) => void;
}

export function IcPackExportsView({
  launchContext,
  orgTheses,
  onNavigateModule,
}: IcPackExportsViewProps) {
  const [packs, setPacks] = useState<IcPackRecord[]>([]);
  const [deals, setDeals] = useState<DealRoomRecord[]>([]);
  const [models, setModels] = useState<IcFinancialModelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(launchContext?.packId ?? null);

  // Assemble new IC Pack form
  const [newCompanyName, setNewCompanyName] = useState(launchContext?.companyName ?? '');
  const [newThesisId, setNewThesisId] = useState(launchContext?.thesisId ?? '');
  const [newDealId, setNewDealId] = useState(launchContext?.dealId ?? '');
  const [newModelId, setNewModelId] = useState(launchContext?.modelId ?? '');
  const [creating, setCreating] = useState(false);

  // Editor state
  const [draftSections, setDraftSections] = useState<IcPackSections | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, dRes, mRes] = await Promise.all([
        fetch('/api/ic-packs', { cache: 'no-store' }),
        fetch('/api/deal-intelligence', { cache: 'no-store' }),
        fetch('/api/financial-models', { cache: 'no-store' }),
      ]);
      if (pRes.ok) {
        const pData = await pRes.json();
        const list = Array.isArray(pData.packs) ? (pData.packs as IcPackRecord[]) : [];
        setPacks(list);
        setSelectedPackId((prev) => {
          if (launchContext?.packId && list.some((x) => x.id === launchContext.packId)) {
            return launchContext.packId;
          }
          if (prev && list.some((x) => x.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      }
      if (dRes.ok) {
        const dData = await dRes.json();
        if (Array.isArray(dData.dealRooms)) setDeals(dData.dealRooms as DealRoomRecord[]);
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        if (Array.isArray(mData.models)) setModels(mData.models as IcFinancialModelRecord[]);
      }
    } catch {
      setNotice({ tone: 'err', text: 'Failed to load IC Packs.' });
    } finally {
      setLoading(false);
    }
  }, [launchContext?.packId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (launchContext?.companyName) setNewCompanyName(launchContext.companyName);
    if (launchContext?.thesisId) setNewThesisId(launchContext.thesisId);
    if (launchContext?.dealId) setNewDealId(launchContext.dealId);
    if (launchContext?.modelId) setNewModelId(launchContext.modelId);
  }, [launchContext?.companyName, launchContext?.dealId, launchContext?.modelId, launchContext?.thesisId]);

  const selectedPack = useMemo(
    () => packs.find((p) => p.id === selectedPackId) ?? packs[0] ?? null,
    [packs, selectedPackId]
  );

  useEffect(() => {
    if (selectedPack) {
      setDraftSections(selectedPack.sections);
    } else {
      setDraftSections(null);
    }
  }, [selectedPack]);

  async function handleAssemblePack(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ic-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: launchContext?.companyId ?? undefined,
          companyName: newCompanyName.trim() || undefined,
          linkedThesisId: newThesisId || undefined,
          linkedDealId: newDealId || undefined,
          linkedModelId: newModelId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Could not assemble IC Pack.' });
        return;
      }
      const created = json.pack as IcPackRecord;
      setPacks((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      setSelectedPackId(created.id);
      setNotice({
        tone: 'ok',
        text: `Assembled IC Pack "${created.title}" (v${created.version}) from live workspace records.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error assembling IC Pack.' });
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdits() {
    if (!selectedPack || !draftSections) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ic-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedPack.id,
          expectedVersion: selectedPack.version,
          sections: draftSections,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Failed to save IC Pack.' });
        return;
      }
      const updated = json.pack as IcPackRecord;
      setPacks((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNotice({ tone: 'ok', text: `Saved IC Pack v${updated.version}.` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving IC Pack.' });
    } finally {
      setSaving(false);
    }
  }

  function triggerDownload(format: 'preread-pdf' | 'deck-pptx' | 'model-xlsx') {
    if (!selectedPack) return;
    window.open(
      `/api/ic-packs/${encodeURIComponent(selectedPack.id)}/export?format=${format}`,
      '_blank',
      'noopener'
    );
    setTimeout(() => void loadAll(), 1500);
  }

  return (
    <div className="space-y-6">
      {/* Header + Assemble Bar */}
      <header className="rounded-2xl bg-white border border-[#E6E4DE] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7C3AED] font-semibold">
              <FileOutput className="h-3.5 w-3.5" />
              <span>Module 5 · Independent Product</span>
            </div>
            <h1 className="editorial-heading text-[28px] leading-tight text-[#111318] font-normal">
              IC Pack &amp; Exports
            </h1>
            <p className="text-xs text-[#52525B] max-w-2xl leading-relaxed">
              Assemble, version and export boardroom-ready Investment Committee materials — 1-Page Investment Pre-Read PDF, 10-Slide IC Presentation PPTX, and live formula-driven Financial Excel Workbooks — from persisted Thesis, Signal, Deal &amp; Model records or standalone drafting.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] font-mono text-[11px] text-[#3F3F46]">
            {packs.length} Saved IC Pack{packs.length === 1 ? '' : 's'}
          </span>
        </div>

        <form
          onSubmit={(e) => void handleAssemblePack(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-2 border-t border-[#F0EEE8]"
        >
          <input
            type="text"
            value={newCompanyName}
            onChange={(e) => setNewCompanyName(e.target.value)}
            placeholder="Company / IC Pack name (standalone or linked)..."
            className="lg:col-span-3 px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
          />
          <select
            value={newThesisId}
            onChange={(e) => setNewThesisId(e.target.value)}
            className="lg:col-span-3 px-2.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
          >
            <option value="">Optional: Attach Thesis...</option>
            <option value="ref_indian_kids_toys_2026_12_02">Indian Kids&apos; Toys (Benchmark)</option>
            {orgTheses.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title.slice(0, 40)}
              </option>
            ))}
          </select>
          <select
            value={newDealId}
            onChange={(e) => setNewDealId(e.target.value)}
            className="lg:col-span-2 px-2.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
          >
            <option value="">Optional: Deal Room...</option>
            {deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.companyName}
              </option>
            ))}
          </select>
          <select
            value={newModelId}
            onChange={(e) => setNewModelId(e.target.value)}
            className="lg:col-span-2 px-2.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
          >
            <option value="">Optional: Fin. Model...</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title.slice(0, 32)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creating}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Assemble Pack
          </button>
        </form>
      </header>

      {notice && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs border flex items-center justify-between gap-2 ${
            notice.tone === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-mono text-[10px] underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Saved Packs Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-[#E6E4DE] p-4 space-y-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
            Saved Investment Materials
          </div>
          {loading ? (
            <div className="py-6 text-center text-xs text-[#71717A]">Loading IC Packs...</div>
          ) : packs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#71717A] space-y-1">
              <FileOutput className="h-5 w-5 mx-auto text-[#A1A1AA]" />
              <div>No IC Packs saved yet.</div>
              <div className="text-[11px]">Assemble one above to generate PDF, PPTX &amp; XLSX deliverables.</div>
            </div>
          ) : (
            packs.map((p) => {
              const active = p.id === selectedPack?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPackId(p.id)}
                  className={`w-full text-left rounded-xl border p-3 transition ${
                    active
                      ? 'bg-[#111318] text-white border-[#111318]'
                      : 'bg-[#FAF9F6] hover:bg-white text-[#111318] border-[#E6E4DE]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{p.companyName}</span>
                    <span className="font-mono text-[10px] opacity-75">v{p.version}</span>
                  </div>
                  <div className={`text-[10.5px] truncate mt-0.5 ${active ? 'text-white/70' : 'text-[#71717A]'}`}>
                    {p.sector} · {p.exportHistory.length} export(s)
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Active Editorial IC Pack Editor & Export Bar */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
          {!selectedPack || !draftSections ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D6D3CC] p-10 text-center space-y-2">
              <FileOutput className="h-7 w-7 text-[#71717A] mx-auto" />
              <div className="text-sm font-medium text-[#111318]">IC Pack Export Studio</div>
              <p className="text-xs text-[#71717A] max-w-md mx-auto">
                Assemble an IC Pack from any Thesis, Commercial Signal profile, Deal Room and Financial Model — or author one standalone — then export directly to PDF, 10-Slide PPTX and formula XLSX.
              </p>
            </div>
          ) : (
            <>
              {/* Deliverable Download Trio + Source Links */}
              <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#111318]">
                      {selectedPack.title}
                    </h2>
                    <div className="text-xs text-[#71717A] mt-0.5">
                      Version v{selectedPack.version} · Updated {selectedPack.updatedAt.slice(0, 16).replace('T', ' ')} UTC
                      {selectedPack.lastEditedByName ? ` by ${selectedPack.lastEditedByName}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveEdits()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save Version v{selectedPack.version + 1}
                  </button>
                </div>

                {/* 3 Real Binary Export Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => triggerDownload('preread-pdf')}
                    className="rounded-xl border border-[#E6E4DE] hover:border-[#111318] bg-[#FAF9F6] hover:bg-white p-3.5 text-left space-y-1 transition group"
                  >
                    <div className="flex items-center justify-between">
                      <FileText className="h-4 w-4 text-[#B91C1C]" />
                      <Download className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#111318]" />
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">A. 1-Page Pre-Read (.PDF)</div>
                    <div className="text-[10.5px] text-[#71717A]">
                      Overview, thesis, traction, commercial signals, mandate fit, risks &amp; next step
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerDownload('deck-pptx')}
                    className="rounded-xl border border-[#E6E4DE] hover:border-[#111318] bg-[#FAF9F6] hover:bg-white p-3.5 text-left space-y-1 transition group"
                  >
                    <div className="flex items-center justify-between">
                      <Presentation className="h-4 w-4 text-[#1D4ED8]" />
                      <Download className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#111318]" />
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">B. 10-Slide IC Deck (.PPTX)</div>
                    <div className="text-[10.5px] text-[#71717A]">
                      Opportunity → Company → Market → Competition → Model → Traction → Recommendation
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerDownload('model-xlsx')}
                    className="rounded-xl border border-[#E6E4DE] hover:border-[#111318] bg-[#FAF9F6] hover:bg-white p-3.5 text-left space-y-1 transition group"
                  >
                    <div className="flex items-center justify-between">
                      <FileSpreadsheet className="h-4 w-4 text-[#0F766E]" />
                      <Download className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#111318]" />
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">C. Financial Workbook (.XLSX)</div>
                    <div className="text-[10.5px] text-[#71717A]">
                      6 live-formula Excel tabs: Assumptions, Revenue, Ownership, Scenarios, Sensitivity, Sources
                    </div>
                  </button>
                </div>

                {/* Linked Provenance Navigation */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F0EEE8]">
                  {selectedPack.linkedThesisId && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule('reader', { thesisId: selectedPack.linkedThesisId! })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-medium"
                    >
                      <ArrowUpRight className="h-3 w-3" /> Original Thesis
                    </button>
                  )}
                  {selectedPack.linkedDealId && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('deal-intelligence', {
                          dealId: selectedPack.linkedDealId!,
                          companyId: selectedPack.companyId ?? null,
                          companyName: selectedPack.companyName,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAF9F6] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium"
                    >
                      <Briefcase className="h-3 w-3" /> Company Deal Room
                    </button>
                  )}
                  {selectedPack.linkedModelId && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('financial-modelling', {
                          modelId: selectedPack.linkedModelId!,
                          companyId: selectedPack.companyId ?? null,
                          companyName: selectedPack.companyName,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAF9F6] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium"
                    >
                      <Calculator className="h-3 w-3" /> Financial Model
                    </button>
                  )}
                  {selectedPack.companyId && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('commercial-signals', {
                          companyId: selectedPack.companyId!,
                          companyName: selectedPack.companyName,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAF9F6] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium"
                    >
                      <Radio className="h-3 w-3" /> Commercial Signals
                    </button>
                  )}
                </div>
              </section>

              {/* Editorial Section Editor */}
              <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
                <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318]">
                  Editorial Document Content (Powers Pre-Read PDF &amp; 10-Slide IC Deck)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(
                    [
                      ['companyOverview', '1. Company Overview'],
                      ['marketOpportunity', '2. Market Opportunity'],
                      ['investmentThesis', '3. Investment Thesis'],
                      ['competition', '4. Competition'],
                      ['businessModel', '5. Business Model'],
                      ['tractionAndUnitEconomics', '6. Traction & Unit Economics'],
                      ['commercialSignals', '7. Commercial Signals'],
                      ['mandateFit', '8. Mandate Fit'],
                      ['risks', '9. Key Risks'],
                      ['recommendation', '10. Recommendation & Next Step'],
                    ] as const
                  ).map(([key, lbl]) => (
                    <div key={key} className="space-y-1">
                      <label className="font-mono text-[10px] uppercase text-[#52525B] font-semibold">
                        {lbl}
                      </label>
                      <textarea
                        rows={3}
                        value={draftSections[key]}
                        onChange={(e) =>
                          setDraftSections((prev) => (prev ? { ...prev, [key]: e.target.value } : prev))
                        }
                        className="w-full p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] leading-relaxed"
                      />
                    </div>
                  ))}
                </div>
              </section>

              {/* Persisted Export History */}
              <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-3">
                <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318] flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Export History ({selectedPack.exportHistory.length})
                </div>
                {selectedPack.exportHistory.length === 0 ? (
                  <p className="text-xs text-[#71717A]">
                    No exports generated yet. Click PDF, PPTX or XLSX above to download and record audit history.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0EEE8] text-xs">
                    {selectedPack.exportHistory.map((ex) => (
                      <div key={ex.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-[#111318]">{ex.fileName}</span>
                          <span className="ml-2 font-mono text-[10px] text-[#71717A]">
                            v{ex.packVersion} · {ex.format}
                          </span>
                        </div>
                        <span className="font-mono text-[10.5px] text-[#71717A]">
                          {ex.exportedBy} · {ex.exportedAt.slice(0, 16).replace('T', ' ')} UTC
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
