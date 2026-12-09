'use client';

// Module 5 — IC Pack & Exports (Independent Investment Materials Studio)
// Generates, edits, versions and downloads real:
//   A. 1-Page Investment Pre-Read PDF
//   B. 10-Slide Investment Committee Presentation PPTX
//   C. Formula-Driven Financial Excel Workbook XLSX
// Assembles from persisted Thesis + Commercial Signals + Deal Intelligence + Financial Models
// OR standalone manual authoring, with persisted Export History.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  FileOutput,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Presentation,
  Radio,
  RefreshCw,
  Save,
} from 'lucide-react';
import type { IcPackRecord, IcPackSections } from '@/lib/modules/icPacks';
import type { DealRoomRecord } from '@/lib/modules/dealIntelligence';
import type { IcFinancialModelRecord } from '@/lib/modules/financialModellingMath';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';
import { useAnimeStaggerReveal, useAnimeStateConfirm } from '@/lib/motion/animeMotion';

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
  const [diligenceDraftText, setDiligenceDraftText] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshingSources, setRefreshingSources] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'preread-pdf' | 'deck-pptx' | 'model-xlsx' | null>(null);
  const [confirmFeedback, setConfirmFeedback] = useState<{
    key: number;
    label: string;
    kind: 'save' | 'refresh' | 'export';
  } | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const loadedDraftKeyRef = useRef<string | null>(null);
  const packWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const confirmPillRef = useRef<HTMLSpanElement | null>(null);
  const exportHistoryPillRef = useRef<HTMLSpanElement | null>(null);
  const noticeRef = useRef<HTMLDivElement | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, dRes, mRes] = await Promise.all([
        fetch('/api/ic-packs', { cache: 'no-store' }),
        fetch('/api/deal-intelligence', { cache: 'no-store' }),
        fetch('/api/financial-models', { cache: 'no-store' }),
      ]);
      if (!pRes.ok) {
        let errText = `Failed to load IC Packs (HTTP ${pRes.status}).`;
        try {
          const j = await pRes.json();
          if (j?.error) errText = j.error;
        } catch { /* ignore */ }
        setNotice({ tone: 'err', text: errText });
      } else {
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

  // Sync draft editor ONLY when selected pack id or content version changes (never clobbered by read-only exportHistory updates!)
  useEffect(() => {
    if (!selectedPack) {
      loadedDraftKeyRef.current = null;
      setDraftSections(null);
      setDiligenceDraftText('');
      return;
    }
    const nextKey = `${selectedPack.id}:v${selectedPack.version}`;
    if (loadedDraftKeyRef.current !== nextKey) {
      loadedDraftKeyRef.current = nextKey;
      setDraftSections(selectedPack.sections);
      setDiligenceDraftText((selectedPack.sections.diligenceQuestions ?? []).join('\n'));
    }
  }, [selectedPack]);

  const staleSources = useMemo(() => {
    if (!selectedPack) return [] as string[];
    const stale: string[] = [];
    const sv = selectedPack.sourceVersions;

    if (selectedPack.linkedThesisId) {
      const th = orgTheses.find((t) => t.id === selectedPack.linkedThesisId);
      if (th) {
        if (typeof sv?.thesisVersion === 'number' && th.version > sv.thesisVersion) {
          stale.push(`Thesis (v${th.version} vs pack v${sv.thesisVersion})`);
        } else if (th.updatedAt && selectedPack.updatedAt && th.updatedAt > selectedPack.updatedAt && sv?.thesisVersion === undefined) {
          stale.push(`Thesis (${th.title.slice(0, 24)} updated)`);
        }
      }
    }
    if (selectedPack.linkedDealId) {
      const dr = deals.find((d) => d.id === selectedPack.linkedDealId);
      if (dr) {
        if (typeof sv?.dealVersion === 'number' && dr.version > sv.dealVersion) {
          stale.push(`Deal Room (v${dr.version} vs pack v${sv.dealVersion})`);
        } else if (dr.updatedAt && selectedPack.updatedAt && dr.updatedAt > selectedPack.updatedAt && sv?.dealVersion === undefined) {
          stale.push(`Deal Room (${dr.companyName} updated)`);
        }
      }
    }
    if (selectedPack.linkedModelId) {
      const fm = models.find((m) => m.id === selectedPack.linkedModelId);
      if (fm) {
        if (typeof sv?.modelVersion === 'number' && fm.version > sv.modelVersion) {
          stale.push(`Financial Model (v${fm.version} vs pack v${sv.modelVersion})`);
        } else if (fm.updatedAt && selectedPack.updatedAt && fm.updatedAt > selectedPack.updatedAt && sv?.modelVersion === undefined) {
          stale.push(`Financial Model (${fm.title.slice(0, 24)} updated)`);
        }
      }
    }
    return stale;
  }, [deals, models, orgTheses, selectedPack]);

  const hasLinkedSources = Boolean(
    selectedPack &&
      (selectedPack.linkedThesisId || selectedPack.linkedDealId || selectedPack.linkedModelId)
  );

  useAnimeStaggerReveal(packWorkspaceRef, '[data-motion-pack]', [selectedPack?.id ?? ''], {
    y: 7,
    duration: 320,
    staggerMs: 38,
  });

  useAnimeStateConfirm(confirmPillRef, confirmFeedback?.key ?? null);
  useAnimeStateConfirm(
    exportHistoryPillRef,
    confirmFeedback?.kind === 'export' ? confirmFeedback.key : null
  );
  useAnimeStateConfirm(noticeRef, notice ? `${notice.tone}:${notice.text}` : null);

  async function handleAssemblePack(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setNotice(null);
    try {
      const trimmedName = newCompanyName.trim();
      const matchesLaunchCompany =
        Boolean(launchContext?.companyId) &&
        Boolean(launchContext?.companyName) &&
        trimmedName.toLowerCase() === (launchContext?.companyName ?? '').trim().toLowerCase();

      const res = await fetch('/api/ic-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: matchesLaunchCompany ? (launchContext?.companyId ?? undefined) : undefined,
          companyName: trimmedName || undefined,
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
      setConfirmFeedback({
        key: Date.now(),
        label: `Assembled v${created.version}`,
        kind: 'save',
      });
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
      const parsedQuestions = diligenceDraftText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const nextSections: IcPackSections = {
        ...draftSections,
        diligenceQuestions: parsedQuestions,
      };
      const res = await fetch('/api/ic-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedPack.id,
          expectedVersion: selectedPack.version,
          sections: nextSections,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Failed to save IC Pack.' });
        return;
      }
      const updated = json.pack as IcPackRecord;
      setPacks((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setConfirmFeedback({
        key: Date.now(),
        label: `Saved v${updated.version}`,
        kind: 'save',
      });
      setNotice({ tone: 'ok', text: `Saved IC Pack v${updated.version}.` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving IC Pack.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleRefreshFromSources() {
    if (!selectedPack) return;
    setRefreshingSources(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ic-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'refresh_from_sources',
          id: selectedPack.id,
          expectedVersion: selectedPack.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Could not refresh IC Pack from linked sources.' });
        return;
      }
      const updated = json.pack as IcPackRecord;
      loadedDraftKeyRef.current = null;
      setPacks((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setConfirmFeedback({
        key: Date.now(),
        label: `Synced v${updated.version}`,
        kind: 'refresh',
      });
      setNotice({
        tone: 'ok',
        text: `Refreshed "${updated.title}" to v${updated.version} from latest linked Thesis, Deal Room, Financial Model & Commercial Signals.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error refreshing IC Pack.' });
    } finally {
      setRefreshingSources(false);
    }
  }

  async function triggerDownload(format: 'preread-pdf' | 'deck-pptx' | 'model-xlsx') {
    if (!selectedPack) return;
    setExportingFormat(format);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/ic-packs/${encodeURIComponent(selectedPack.id)}/export?format=${encodeURIComponent(format)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        let errText = `Export failed (HTTP ${res.status}).`;
        try {
          const j = await res.json();
          if (j?.error) errText = j.error;
        } catch { /* non-JSON error */ }
        setNotice({ tone: 'err', text: errText });
        return;
      }

      const blob = await res.blob();
      const cd = res.headers.get('content-disposition') || '';
      const nameMatch = cd.match(/filename="([^"]+)"/i);
      const fallbackExt = format === 'preread-pdf' ? 'pdf' : format === 'deck-pptx' ? 'pptx' : 'xlsx';
      const downloadName = nameMatch?.[1] || `ic-pack-v${selectedPack.version}.${fallbackExt}`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      // Update exportHistory in-place without reloading or clobbering unsaved draft textareas
      const histRes = await fetch(`/api/ic-packs?packId=${encodeURIComponent(selectedPack.id)}`, {
        cache: 'no-store',
      });
      if (histRes.ok) {
        const histJson = await histRes.json();
        const freshPack = histJson.pack as IcPackRecord | undefined;
        if (freshPack) {
          setPacks((prev) =>
            prev.map((p) =>
              p.id === freshPack.id
                ? { ...p, exportHistory: freshPack.exportHistory, version: freshPack.version }
                : p
            )
          );
        }
      }
      setConfirmFeedback({
        key: Date.now(),
        label: `Exported ${fallbackExt.toUpperCase()}`,
        kind: 'export',
      });
      setNotice({ tone: 'ok', text: `Downloaded ${downloadName} and logged to Export History.` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error downloading IC Pack export.' });
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Assemble Bar */}
      <header className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#1D4ED8] font-semibold">
              <FileOutput className="h-3.5 w-3.5 shrink-0" />
              <span>05 · IC Pack &amp; Exports</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-[30px] font-medium tracking-[-0.02em] leading-[1.15] text-[#111318]">
              IC Pack &amp; Exports
            </h1>
            <p className="max-w-[66ch] text-[13.5px] text-[#52525B] leading-relaxed">
              Assemble, version, and export boardroom-ready Investment Committee PDFs, 10-slide decks, and live formula financial workbooks.
            </p>
          </div>
          <span className="self-start px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[11px] tabular-nums text-[#3F3F46] shrink-0">
            {packs.length} Saved IC Pack{packs.length === 1 ? '' : 's'}
          </span>
        </div>

        <form
          onSubmit={(e) => void handleAssemblePack(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-3 border-t border-[#EEECE6]"
        >
          <div className="lg:col-span-3">
            <label htmlFor="icp-new-company" className="sr-only">
              Company or IC Pack Name
            </label>
            <input
              id="icp-new-company"
              type="text"
              value={newCompanyName}
              onChange={(e) => setNewCompanyName(e.target.value)}
              placeholder="Company / IC Pack name (standalone or linked)..."
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="icp-new-thesis" className="sr-only">
              Attach Investment Thesis
            </label>
            <select
              id="icp-new-thesis"
              value={newThesisId}
              onChange={(e) => setNewThesisId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
            >
              <option value="">Optional: Attach Thesis...</option>
              <option value="ref_indian_kids_toys_2026_12_02">Indian Kids&apos; Toys (Benchmark)</option>
              {orgTheses.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title.slice(0, 40)}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="icp-new-deal" className="sr-only">
              Attach Deal Room
            </label>
            <select
              id="icp-new-deal"
              value={newDealId}
              onChange={(e) => setNewDealId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
            >
              <option value="">Optional: Deal Room...</option>
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.companyName}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="icp-new-model" className="sr-only">
              Attach Financial Model
            </label>
            <select
              id="icp-new-model"
              value={newModelId}
              onChange={(e) => setNewModelId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs"
            >
              <option value="">Optional: Fin. Model...</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title.slice(0, 32)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium disabled:opacity-60 interactive-press"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Assemble Pack
          </button>
        </form>
      </header>

      {notice && (
        <div
          ref={noticeRef}
          role="status"
          aria-live="polite"
          className={`rounded-xl px-4 py-2.5 text-xs border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
            notice.tone === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : notice.tone === 'warn'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="self-end sm:self-auto font-mono text-[10px] underline interactive-press"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Saved Packs Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-4 sm:p-5 space-y-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
            Saved Investment Materials
          </div>
          {loading ? (
            <div className="py-10 px-6 text-center text-xs text-[#71717A]">Loading IC Packs...</div>
          ) : packs.length === 0 ? (
            <div className="py-10 px-6 text-center text-xs text-[#71717A] space-y-2.5">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <FileOutput className="h-4 w-4" />
              </div>
              <div className="font-semibold text-[#111318]">No IC Packs saved yet</div>
              <div className="text-[11.5px] leading-relaxed">
                Assemble one above to generate PDF, PPTX &amp; XLSX deliverables.
              </div>
            </div>
          ) : (
            packs.map((p) => {
              const active = p.id === selectedPack?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPackId(p.id);
                    setConfirmFeedback(null);
                  }}
                  className={`w-full text-left rounded-xl border p-3 transition-colors duration-[140ms] interactive-press ${
                    active
                      ? 'bg-[#111318] text-white border-[#111318]'
                      : 'bg-[#FAF9F6] hover:bg-[#FAF9F5] hover:border-[#D6D3CC] text-[#111318] border-[#E7E5E0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{p.companyName}</span>
                    <span className="font-mono text-[10px] tabular-nums opacity-75">v{p.version}</span>
                  </div>
                  <div className={`text-[10.5px] truncate mt-0.5 tabular-nums ${active ? 'text-white/70' : 'text-[#71717A]'}`}>
                    {p.sector} · {p.exportHistory.length} export(s)
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Active Editorial IC Pack Editor & Export Bar */}
        <div ref={packWorkspaceRef} className="lg:col-span-9 space-y-5 min-w-0">
          {!selectedPack || !draftSections ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D6D3CC] shadow-[0_1px_2px_rgba(17,19,24,0.03)] py-10 px-6 text-center space-y-3">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <FileOutput className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-[#111318]">IC Pack Export Studio</div>
              <p className="text-xs text-[#71717A] max-w-md mx-auto leading-relaxed">
                Assemble an IC Pack from any Thesis, Commercial Signal profile, Deal Room and Financial Model — or author one standalone — then export directly to PDF, 10-Slide PPTX and formula XLSX.
              </p>
            </div>
          ) : (
            <div key={selectedPack.id} className="space-y-5 tab-content-enter">
              {/* Deliverable Download Trio + Source Links */}
              <section data-motion-pack className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl sm:text-2xl font-medium tracking-[-0.015em] text-[#111318]">
                        {selectedPack.title}
                      </h2>
                      <span
                        ref={confirmPillRef}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold tabular-nums ${
                          confirmFeedback
                            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F766E]'
                            : 'bg-[#FAF9F6] border-[#E7E5E0] text-[#52525B]'
                        }`}
                      >
                        {confirmFeedback ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            {confirmFeedback.label}
                          </>
                        ) : (
                          <>
                            v{selectedPack.version} · {selectedPack.exportHistory.length} export
                            {selectedPack.exportHistory.length === 1 ? '' : 's'}
                          </>
                        )}
                      </span>
                    </div>
                    <div className="text-xs text-[#71717A] mt-1 tabular-nums">
                      Version v{selectedPack.version} · Updated {selectedPack.updatedAt.slice(0, 16).replace('T', ' ')} UTC
                      {selectedPack.lastEditedByName ? ` by ${selectedPack.lastEditedByName}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasLinkedSources && (
                      <button
                        type="button"
                        disabled={refreshingSources}
                        onClick={() => void handleRefreshFromSources()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#111318] text-xs font-medium disabled:opacity-50 interactive-press"
                      >
                        {refreshingSources ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Refresh from Linked Sources
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveEdits()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium tabular-nums disabled:opacity-50 interactive-press"
                    >
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save Version v{selectedPack.version + 1}
                    </button>
                  </div>
                </div>

                {staleSources.length > 0 && (
                  <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Linked source updates available: {staleSources.join(', ')}. Refresh to sync latest numbers into this IC Pack.
                    </span>
                    <button
                      type="button"
                      disabled={refreshingSources}
                      onClick={() => void handleRefreshFromSources()}
                      className="self-start sm:self-auto font-mono text-[10.5px] font-semibold underline interactive-press"
                    >
                      Refresh now
                    </button>
                  </div>
                )}

                {!selectedPack.linkedModelId && (
                  <div className="rounded-xl bg-[#FFFBEB]/70 border border-[#FDE68A] px-3.5 py-2 text-[11.5px] text-[#92400E] flex items-center gap-2 tabular-nums">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      No saved Financial Model linked — the Financial Workbook (.XLSX) export uses baseline template inputs (₹5 cr cheque, ₹55 cr pre-money, 65% CAGR) until you attach a model from Module 4.
                    </span>
                  </div>
                )}

                {/* 3 Real Binary Export Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    type="button"
                    disabled={exportingFormat !== null}
                    onClick={() => void triggerDownload('preread-pdf')}
                    className="rounded-xl border border-[#E7E5E0] hover:border-[#C8C4BA] bg-[#FAF9F6] hover:bg-white p-4 text-left space-y-1.5 transition-colors duration-[140ms] group disabled:opacity-60 interactive-press"
                  >
                    <div className="flex items-center justify-between">
                      <FileText className="h-4 w-4 text-[#B91C1C]" />
                      {exportingFormat === 'preread-pdf' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#111318]" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#111318]" />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">A. 1-Page Pre-Read (.PDF)</div>
                    <div className="text-[10.5px] text-[#71717A] leading-relaxed">
                      Overview, thesis, competition, traction, commercial signals, mandate fit, risks &amp; next step
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={exportingFormat !== null}
                    onClick={() => void triggerDownload('deck-pptx')}
                    className="rounded-xl border border-[#E7E5E0] hover:border-[#C8C4BA] bg-[#FAF9F6] hover:bg-white p-4 text-left space-y-1.5 transition-colors duration-[140ms] group disabled:opacity-60 interactive-press"
                  >
                    <div className="flex items-center justify-between">
                      <Presentation className="h-4 w-4 text-[#1D4ED8]" />
                      {exportingFormat === 'deck-pptx' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#111318]" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#111318]" />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">B. 10-Slide IC Deck (.PPTX)</div>
                    <div className="text-[10.5px] text-[#71717A] leading-relaxed">
                      Opportunity → Company → Market → Competition → Model → Traction → Recommendation
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={exportingFormat !== null}
                    onClick={() => void triggerDownload('model-xlsx')}
                    className="rounded-xl border border-[#E7E5E0] hover:border-[#C8C4BA] bg-[#FAF9F6] hover:bg-white p-4 text-left space-y-1.5 transition-colors duration-[140ms] group disabled:opacity-60 interactive-press"
                  >
                    <div className="flex items-center justify-between">
                      <FileSpreadsheet className="h-4 w-4 text-[#0F766E]" />
                      {exportingFormat === 'model-xlsx' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#111318]" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#111318]" />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#111318]">C. Financial Workbook (.XLSX)</div>
                    <div className="text-[10.5px] text-[#71717A] leading-relaxed">
                      6 live-formula Excel tabs: Assumptions, Revenue, Ownership, Scenarios, Sensitivity, Sources
                    </div>
                  </button>
                </div>

                {/* Linked Provenance Navigation */}
                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#EEECE6]">
                  {selectedPack.linkedThesisId && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule('reader', { thesisId: selectedPack.linkedThesisId! })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-medium interactive-press"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAF9F6] hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium interactive-press"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAF9F6] hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium interactive-press"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FAF9F6] hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[#111318] text-[11px] font-medium interactive-press"
                    >
                      <Radio className="h-3 w-3" /> Commercial Signals
                    </button>
                  )}
                </div>
              </section>

              {/* Editorial Section Editor */}
              <section data-motion-pack className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-4">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#111318]">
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
                      ['recommendation', '10. Recommendation Posture'],
                      ['suggestedNextStep', '11. Suggested Next Step'],
                    ] as const
                  ).map(([key, lbl]) => {
                    const fieldId = `icp-section-${key}`;
                    return (
                      <div key={key} className="space-y-1">
                        <label
                          htmlFor={fieldId}
                          className="block font-mono text-[10px] uppercase text-[#52525B] font-semibold"
                        >
                          {lbl}
                        </label>
                        <textarea
                          id={fieldId}
                          rows={3}
                          value={draftSections[key]}
                          onChange={(e) =>
                            setDraftSections((prev) => (prev ? { ...prev, [key]: e.target.value } : prev))
                          }
                          className="w-full p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] leading-relaxed transition-colors focus:outline-none focus:border-[#111318]"
                        />
                      </div>
                    );
                  })}

                  <div className="space-y-1">
                    <label
                      htmlFor="icp-section-diligenceQuestions"
                      className="block font-mono text-[10px] uppercase text-[#52525B] font-semibold"
                    >
                      12. Top Diligence Questions (one per line)
                    </label>
                    <textarea
                      id="icp-section-diligenceQuestions"
                      rows={3}
                      value={diligenceDraftText}
                      onChange={(e) => {
                        const rawText = e.target.value;
                        setDiligenceDraftText(rawText);
                        setDraftSections((prev) =>
                          prev
                            ? {
                                ...prev,
                                diligenceQuestions: rawText
                                  .split('\n')
                                  .map((line) => line.trim())
                                  .filter(Boolean),
                              }
                            : prev
                        );
                      }}
                      placeholder="Enter one diligence question per line..."
                      className="w-full p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] leading-relaxed transition-colors focus:outline-none focus:border-[#111318]"
                    />
                  </div>
                </div>
              </section>

              {/* Persisted Export History */}
              <section data-motion-pack className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#111318] flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    Export History ({selectedPack.exportHistory.length})
                  </div>
                  <span
                    ref={exportHistoryPillRef}
                    className={`self-start sm:self-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium tabular-nums ${
                      confirmFeedback?.kind === 'export'
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F766E] font-semibold'
                        : 'bg-[#FAF9F6] border-[#E7E5E0] text-[#71717A]'
                    }`}
                  >
                    {confirmFeedback?.kind === 'export' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        {confirmFeedback.label} · Logged
                      </>
                    ) : (
                      `Audit Trail · ${selectedPack.exportHistory.length} logged`
                    )}
                  </span>
                </div>
                {selectedPack.exportHistory.length === 0 ? (
                  <div className="py-10 px-6 text-center">
                    <p className="text-xs text-[#71717A] leading-relaxed">
                      No exports generated yet. Click PDF, PPTX or XLSX above to download and record audit history.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EEECE6] text-xs">
                    {selectedPack.exportHistory.map((ex) => (
                      <div
                        key={ex.id}
                        className="py-2.5 px-2 -mx-2 rounded-lg transition-colors duration-[140ms] hover:bg-[#FAF9F5] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#111318] break-all">{ex.fileName}</span>
                          <span className="ml-2 font-mono text-[10px] tabular-nums text-[#71717A]">
                            v{ex.packVersion} · {ex.format}
                          </span>
                        </div>
                        <span className="font-mono text-[10.5px] tabular-nums text-[#71717A] shrink-0">
                          {ex.exportedBy} · {ex.exportedAt.slice(0, 16).replace('T', ' ')} UTC
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
