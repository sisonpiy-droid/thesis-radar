'use client';

// Module 4 — IC Financial Modelling (Independent Financial Desk)
// Transparent Bear/Base/Bull/Custom VC return modelling: ownership, dilution,
// revenue projections, margin assumptions, exit scenarios, MOIC, IRR, required exit revenue,
// 2D sensitivity matrices & live formula-driven XLSX export.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Calculator,
  CheckCircle2,
  Download,
  FileOutput,
  Loader2,
  Plus,
  Save,
} from 'lucide-react';
import {
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  computeIcFinancialModel,
  sanitizeFinancialModelInputs,
  type FinancialModelInputs,
  type IcFinancialModelRecord,
  type ModelAssumptionSource,
} from '@/lib/modules/financialModellingMath';
import type { DealDocumentKind, DealRoomRecord, ExtractedDealMetric } from '@/lib/modules/dealIntelligence';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';

type DealRoomWithAuthoritative = DealRoomRecord & {
  authoritativeMetrics?: Partial<Record<ExtractedDealMetric['metricKey'], ExtractedDealMetric>>;
};

const DOC_KIND_PRIORITY: Record<DealDocumentKind, number> = {
  mis_spreadsheet: 3,
  pitch_deck: 2,
  founder_call_notes: 1,
  other: 0,
};

function pickAuthoritativeDealMetric(
  room: DealRoomWithAuthoritative,
  key: ExtractedDealMetric['metricKey']
): ExtractedDealMetric | undefined {
  const direct = room.authoritativeMetrics?.[key];
  if (direct) return direct;

  const candidates = (room.extractedMetrics ?? [])
    .map((metric, idx) => ({ metric, idx }))
    .filter(({ metric }) => metric.metricKey === key);
  if (candidates.length === 0) return undefined;

  const docUploadedAt = new Map(
    (room.documents ?? []).map((d) => [d.id, d.uploadedAt || ''])
  );

  candidates.sort((a, b) => {
    const prioDiff =
      (DOC_KIND_PRIORITY[b.metric.citation.documentKind] ?? 0) -
      (DOC_KIND_PRIORITY[a.metric.citation.documentKind] ?? 0);
    if (prioDiff !== 0) return prioDiff;
    const timeA = docUploadedAt.get(a.metric.citation.documentId) ?? '';
    const timeB = docUploadedAt.get(b.metric.citation.documentId) ?? '';
    const timeDiff = timeB.localeCompare(timeA);
    if (timeDiff !== 0) return timeDiff;
    return b.idx - a.idx;
  });

  return candidates[0].metric;
}

interface IcFinancialModellingViewProps {
  launchContext?: CrossModuleLaunchContext;
  onNavigateModule: (
    target: 'deal-intelligence' | 'ic-pack' | 'reader' | 'commercial-signals',
    ctx: CrossModuleLaunchContext
  ) => void;
}

export function IcFinancialModellingView({
  launchContext,
  onNavigateModule,
}: IcFinancialModellingViewProps) {
  const [models, setModels] = useState<IcFinancialModelRecord[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(launchContext?.modelId ?? null);
  const [title, setTitle] = useState(
    launchContext?.companyName ? `${launchContext.companyName} — IC Return Model` : 'Standalone VC Return Model'
  );
  const [companyId, setCompanyId] = useState<string | undefined>(launchContext?.companyId ?? undefined);
  const [boundCompanyName, setBoundCompanyName] = useState<string>(launchContext?.companyName ?? '');
  const [companyName, setCompanyName] = useState<string>(launchContext?.companyName ?? '');
  const [linkedThesisId, setLinkedThesisId] = useState<string | undefined>(launchContext?.thesisId ?? undefined);
  const [linkedDealId, setLinkedDealId] = useState<string | undefined>(launchContext?.dealId ?? undefined);
  const [activeCase, setActiveCase] = useState<'Bear' | 'Base' | 'Bull' | 'Custom'>('Base');
  const [inputs, setInputs] = useState<FinancialModelInputs>(DEFAULT_FINANCIAL_MODEL_INPUTS);
  const [provenance, setProvenance] = useState<ModelAssumptionSource[]>([]);
  const [modelVersion, setModelVersion] = useState<number | undefined>(undefined);
  const [isDirty, setIsDirty] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importingDeal, setImportingDeal] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const effectiveCompanyId = useMemo(() => {
    if (!companyId) return undefined;
    const current = companyName.trim().toLowerCase();
    const bound = boundCompanyName.trim().toLowerCase();
    if (!current || !bound || current !== bound) return undefined;
    return companyId;
  }, [boundCompanyName, companyId, companyName]);

  const applyModelToEditor = useCallback((m: IcFinancialModelRecord) => {
    setSelectedModelId(m.id);
    setTitle(m.title);
    setCompanyId(m.companyId);
    setBoundCompanyName(m.companyName ?? '');
    setCompanyName(m.companyName ?? '');
    setLinkedThesisId(m.linkedThesisId);
    setLinkedDealId(m.linkedDealId);
    setActiveCase(m.activeCase);
    setInputs(sanitizeFinancialModelInputs(m.inputs));
    setProvenance(m.provenance ?? []);
    setModelVersion(m.version);
    setIsDirty(false);
  }, []);

  const importMetricsFromDeal = useCallback(async (dealId: string) => {
    setImportingDeal(true);
    try {
      const res = await fetch(`/api/deal-intelligence?dealId=${encodeURIComponent(dealId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        let errText = `Could not sync Deal Room metrics (HTTP ${res.status}).`;
        try {
          const errJson = await res.json();
          if (errJson?.error) errText = errJson.error;
        } catch { /* non-JSON error */ }
        setNotice({ tone: 'err', text: errText });
        return;
      }
      const data = await res.json();
      const room = data.dealRoom as DealRoomWithAuthoritative | undefined;
      if (!room) {
        setNotice({ tone: 'warn', text: 'Linked Deal Room was not found or returned empty data.' });
        return;
      }

      const patch: Partial<FinancialModelInputs> = {};
      const prov: ModelAssumptionSource[] = [];

      const pre = pickAuthoritativeDealMetric(room, 'pre_money_valuation_cr');
      if (pre && Number.isFinite(pre.value)) {
        patch.preMoneyValuationCr = pre.value;
        prov.push({
          field: 'preMoneyValuationCr',
          tag: 'company_reported',
          originNote: `Imported from Deal Room (${pre.citation.documentName} · ${pre.citation.location})`,
        });
      }
      const raise = pickAuthoritativeDealMetric(room, 'raise_size_cr');
      if (raise && Number.isFinite(raise.value)) {
        patch.investmentAmountCr = Math.min(raise.value, 10);
        prov.push({
          field: 'investmentAmountCr',
          tag: 'company_reported',
          originNote: `Derived from round ask (${raise.citation.documentName} · ${raise.citation.location})`,
        });
      }
      const rev = pickAuthoritativeDealMetric(room, 'annual_revenue_cr');
      if (rev && Number.isFinite(rev.value)) {
        patch.currentAnnualRevenueCr = rev.value;
        prov.push({
          field: 'currentAnnualRevenueCr',
          tag: 'company_reported',
          originNote: `Imported from Deal Room (${rev.citation.documentName} · ${rev.citation.location})`,
        });
      }
      const gm = pickAuthoritativeDealMetric(room, 'gross_margin_pct');
      if (gm && Number.isFinite(gm.value)) {
        patch.grossMarginPct = gm.value;
        prov.push({
          field: 'grossMarginPct',
          tag: 'company_reported',
          originNote: `Imported from Deal Room (${gm.citation.documentName} · ${gm.citation.location})`,
        });
      }

      if (prov.length > 0) {
        setInputs((prev) => sanitizeFinancialModelInputs({ ...prev, ...patch }));
        setProvenance((prev) => {
          const merged = new Map(prev.map((item) => [item.field, item]));
          for (const item of prov) {
            merged.set(item.field, item);
          }
          return Array.from(merged.values());
        });
        setIsDirty(true);
        setNotice({
          tone: 'ok',
          text: `Imported ${prov.length} cited company-reported metric(s) from ${room.companyName} Deal Room (prioritizing MIS > Deck > Notes). Remaining inputs stay tagged as user assumptions.`,
        });
      } else {
        setNotice({
          tone: 'warn',
          text: `No model-compatible metrics extracted yet in ${room.companyName} Deal Room.`,
        });
      }
    } catch {
      setNotice({ tone: 'err', text: 'Network error syncing Deal Room metrics.' });
    } finally {
      setImportingDeal(false);
    }
  }, []);

  const loadModels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/financial-models', { cache: 'no-store' });
      if (!res.ok) {
        let errText = `Could not load saved financial models (HTTP ${res.status}).`;
        try {
          const errJson = await res.json();
          if (errJson?.error) errText = errJson.error;
        } catch { /* non-JSON error */ }
        setNotice({ tone: 'err', text: errText });
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data.models) ? (data.models as IcFinancialModelRecord[]) : [];
      setModels(list);

      if (launchContext?.modelId) {
        const found = list.find((m) => m.id === launchContext.modelId);
        if (found) {
          applyModelToEditor(found);
          return;
        }
      }
      if (launchContext?.companyId) {
        const byComp = list.find((m) => m.companyId === launchContext.companyId);
        if (byComp) {
          applyModelToEditor(byComp);
          return;
        }
      }
      if (!launchContext?.companyName && list.length > 0) {
        applyModelToEditor(list[0]);
      }
    } catch {
      setNotice({ tone: 'err', text: 'Could not load saved financial models.' });
    } finally {
      setLoading(false);
    }
  }, [applyModelToEditor, launchContext?.companyId, launchContext?.companyName, launchContext?.modelId]);

  // Sequence loadModels BEFORE importMetricsFromDeal so Deal Room metrics are never clobbered
  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      await loadModels();
      if (cancelled) return;
      if (launchContext?.dealId) {
        setLinkedDealId(launchContext.dealId);
        await importMetricsFromDeal(launchContext.dealId);
      }
    }
    void initialize();
    return () => {
      cancelled = true;
    };
  }, [loadModels, importMetricsFromDeal, launchContext?.dealId]);

  const sanitizedInputs = useMemo(() => sanitizeFinancialModelInputs(inputs), [inputs]);

  // Live pure-formula calculation on every input change (sub-millisecond)
  const computed = useMemo(
    () => computeIcFinancialModel(sanitizedInputs, activeCase),
    [sanitizedInputs, activeCase]
  );

  function updateField<K extends keyof FinancialModelInputs>(key: K, val: FinancialModelInputs[K]) {
    if (key !== 'exitMultipleBasis' && !Number.isFinite(Number(val))) return;
    setInputs((prev) => ({ ...prev, [key]: val }));
    setIsDirty(true);
    setProvenance((prev) => [
      ...prev.filter((p) => p.field !== key),
      {
        field: key,
        tag: 'user_assumption',
        originNote: 'Manually edited assumption in IC Financial Modelling',
      },
    ]);
  }

  function startNewStandalone() {
    setSelectedModelId(null);
    setModelVersion(undefined);
    setCompanyId(undefined);
    setBoundCompanyName('');
    setCompanyName('');
    setLinkedThesisId(undefined);
    setLinkedDealId(undefined);
    setTitle('Standalone VC Return Model');
    setInputs(DEFAULT_FINANCIAL_MODEL_INPUTS);
    setActiveCase('Base');
    setProvenance([]);
    setIsDirty(false);
    setNotice(null);
  }

  async function handleSaveModel() {
    setSaving(true);
    setNotice(null);
    try {
      const cleanInputs = sanitizeFinancialModelInputs(inputs);
      const res = await fetch('/api/financial-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedModelId ?? undefined,
          title: title.trim() || 'IC Return Model',
          standalone: !effectiveCompanyId && !companyName.trim(),
          companyId: effectiveCompanyId,
          companyName: companyName.trim() || undefined,
          linkedThesisId,
          linkedDealId,
          activeCase,
          inputs: cleanInputs,
          provenance,
          expectedVersion: modelVersion,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Could not save financial model.' });
        return;
      }
      const saved = json.model as IcFinancialModelRecord;
      setModels((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
      applyModelToEditor(saved);
      setNotice({
        tone: 'ok',
        text: `Saved "${saved.title}" (v${saved.version}) — ready for formula XLSX export or IC Pack inclusion.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving model.' });
    } finally {
      setSaving(false);
    }
  }

  const provTagFor = (field: string) =>
    provenance.find((p) => p.field === field)?.tag ?? 'user_assumption';

  const activeSc = computed.activeScenario;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="rounded-2xl bg-white border border-[#E6E4DE] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#0F766E] font-semibold">
              <Calculator className="h-3.5 w-3.5" />
              <span>Module 4 · Independent Product</span>
            </div>
            <h1 className="editorial-heading text-[28px] leading-tight text-[#111318] font-normal">
              IC Financial Modelling
            </h1>
            <p className="text-xs text-[#52525B] max-w-2xl leading-relaxed">
              Model entry ownership, dilution, Bear/Base/Bull/Custom exit scenarios, MOIC, IRR, required exit revenue and 2D sensitivities using transparent formulas — with live formula-driven Excel workbook exports. Assumptions are never disguised as verified facts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={startNewStandalone}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs font-medium text-[#111318]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Standalone Model
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveModel()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {isDirty ? 'Save Edits' : 'Save Model'}
            </button>
            {selectedModelId && (
              <a
                href={`/api/financial-models/${encodeURIComponent(selectedModelId)}/export`}
                onClick={() => {
                  if (isDirty) {
                    setNotice({
                      tone: 'warn',
                      text: `Exported last saved snapshot (v${modelVersion ?? 1}). You have unsaved edits — click "Save Edits" to include your latest assumptions in the XLSX export.`,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-medium"
              >
                <Download className="h-3.5 w-3.5" />
                Formula XLSX{isDirty ? ' (Saved v' + (modelVersion ?? 1) + ')' : ''}
              </a>
            )}
          </div>
        </div>

        {isDirty && selectedModelId && (
          <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[11px] text-[#92400E] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Unsaved edits active — Formula XLSX download reflects saved v{modelVersion ?? 1} until you click Save Edits.
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveModel()}
              className="font-mono text-[10.5px] font-semibold underline"
            >
              Save now
            </button>
          </div>
        )}

        {/* Saved Models Picker + Cross-Module Context Links */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0EEE8]">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="fin-saved-models" className="sr-only">
              Select Saved Financial Model
            </label>
            <select
              id="fin-saved-models"
              value={selectedModelId ?? ''}
              onChange={(e) => {
                const found = models.find((m) => m.id === e.target.value);
                if (found) applyModelToEditor(found);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] min-w-[220px]"
            >
              <option value="">{loading ? 'Loading models...' : `Saved Models (${models.length})`}</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} (v{m.version} · {m.computed.activeScenario.moic}x)
                </option>
              ))}
            </select>

            {linkedDealId && (
              <button
                type="button"
                disabled={importingDeal}
                onClick={() => void importMetricsFromDeal(linkedDealId)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-medium text-[#1D4ED8]"
              >
                {importingDeal ? <Loader2 className="h-3 w-3 animate-spin" /> : <Briefcase className="h-3 w-3" />}
                Sync Metrics from Deal Room
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {linkedThesisId && (
              <button
                type="button"
                onClick={() => onNavigateModule('reader', { thesisId: linkedThesisId })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-[11px] font-medium text-[#111318] hover:border-[#111318]"
              >
                <ArrowUpRight className="h-3 w-3" /> Supporting Thesis
              </button>
            )}
            {effectiveCompanyId && (
              <button
                type="button"
                onClick={() =>
                  onNavigateModule('deal-intelligence', {
                    companyId: effectiveCompanyId,
                    companyName,
                    dealId: linkedDealId ?? null,
                    thesisId: linkedThesisId ?? null,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-[11px] font-medium text-[#111318] hover:border-[#111318]"
              >
                <Briefcase className="h-3 w-3" /> Source Company
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onNavigateModule('ic-pack', {
                  companyId: effectiveCompanyId ?? null,
                  companyName: companyName || title,
                  thesisId: linkedThesisId ?? null,
                  dealId: linkedDealId ?? null,
                  modelId: selectedModelId ?? null,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-[11px] font-medium text-[#111318] hover:border-[#111318]"
            >
              <FileOutput className="h-3 w-3 text-[#7C3AED]" /> Send Model to IC Pack
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl px-4 py-2.5 text-xs border flex items-center justify-between gap-2 ${
            notice.tone === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : notice.tone === 'warn'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-mono text-[10px] underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Compact Top KPI Summary Strip on Smaller Viewports (below xl) */}
      <section
        aria-label="Live Model KPI Summary"
        className="xl:hidden rounded-2xl bg-white border border-[#E6E4DE] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono"
      >
        <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] px-2.5 py-2">
          <div className="text-[9px] uppercase text-[#71717A]">{activeSc.caseName} MOIC</div>
          <div className={`text-sm font-bold ${activeSc.clearsTargetMoic ? 'text-[#0F766E]' : 'text-[#B45309]'}`}>
            {activeSc.moic}x
          </div>
        </div>
        <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] px-2.5 py-2">
          <div className="text-[9px] uppercase text-[#71717A]">Implied IRR</div>
          <div className="text-sm font-bold text-[#1D4ED8]">{activeSc.irrPct}%</div>
        </div>
        <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] px-2.5 py-2">
          <div className="text-[9px] uppercase text-[#71717A]">Exit Val (Y{sanitizedInputs.holdingPeriodYears})</div>
          <div className="text-sm font-bold text-[#111318]">
            ₹{activeSc.exitValuationCr.toLocaleString('en-IN')} cr
          </div>
        </div>
        <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] px-2.5 py-2">
          <div className="text-[9px] uppercase text-[#71717A]">Req Exit Rev</div>
          <div className="text-xs font-bold text-[#111318] truncate">
            {activeSc.requiredExitRevenueForTargetMoicCr === null
              ? 'N/A (EBITDA ≤ 0%)'
              : `₹${activeSc.requiredExitRevenueForTargetMoicCr} cr`}
          </div>
        </div>
      </section>

      {/* Main Dense Two-Pane Financial Desk */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Inputs Rail */}
        <section className="xl:col-span-4 rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
          <div className="space-y-2">
            <div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#111318]">
              Model Identity &amp; Assumptions
            </div>
            <div className="space-y-1">
              <label htmlFor="fin-model-title" className="block text-[11px] font-medium text-[#52525B]">
                Model Title
              </label>
              <input
                id="fin-model-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Model title"
                className="w-full px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs font-medium text-[#111318]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fin-company-name" className="block text-[11px] font-medium text-[#52525B]">
                Company Name
              </label>
              <input
                id="fin-company-name"
                type="text"
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Company name (leave blank for standalone)"
                className="w-full px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318]"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#F0EEE8]">
            {(
              [
                ['investmentAmountCr', 'Investment Cheque (₹ cr)', 0.5, 50, 0.5],
                ['preMoneyValuationCr', 'Pre-Money Valuation (₹ cr)', 5, 500, 1],
                ['currentAnnualRevenueCr', 'Current Annual Revenue (₹ cr)', 0.5, 500, 0.5],
                ['revenueCagrPct', 'Revenue CAGR (%)', 5, 200, 1],
                ['grossMarginPct', 'Gross Margin (%)', 10, 90, 1],
                ['ebitdaMarginAtExitPct', 'Exit EBITDA Margin (%)', -10, 45, 1],
                ['futureDilutionPct', 'Future Dilution (%)', 0, 75, 1],
                ['exitMultiple', `Exit Multiple (x ${sanitizedInputs.exitMultipleBasis.toUpperCase()})`, 1, 25, 0.25],
                ['holdingPeriodYears', 'Holding Period (Years)', 3, 12, 1],
                ['targetFundMoic', 'Target Fund MOIC (x)', 2, 15, 0.5],
              ] as const
            ).map(([field, label, min, max, step]) => {
              const tag = provTagFor(field);
              const inputId = `fin-input-${field}`;
              return (
                <div key={field} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label htmlFor={inputId} className="font-medium text-[#3F3F46]">
                      {label}
                    </label>
                    <span
                      className={`font-mono text-[9px] uppercase px-1.5 py-0.5 rounded ${
                        tag === 'company_reported'
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : tag === 'verified_fact'
                            ? 'bg-[#ECFDF5] text-[#0F766E]'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {tag.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <input
                    id={inputId}
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    value={inputs[field]}
                    onChange={(e) => {
                      const rawVal = e.target.value;
                      if (rawVal === '') return;
                      updateField(field, Number(rawVal));
                    }}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums"
                  />
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="font-medium text-[#3F3F46]">Exit Multiple Basis</span>
              <div className="inline-flex rounded-lg border border-[#E2DFD7] overflow-hidden">
                {(['revenue', 'ebitda'] as const).map((basis) => (
                  <button
                    key={basis}
                    type="button"
                    onClick={() => updateField('exitMultipleBasis', basis)}
                    className={`px-2.5 py-1 text-[11px] font-mono uppercase ${
                      sanitizedInputs.exitMultipleBasis === basis
                        ? 'bg-[#111318] text-white'
                        : 'bg-[#FAF9F6] text-[#52525B]'
                    }`}
                  >
                    {basis}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right Outputs: KPI Strip, Scenarios, Schedule, 2D Sensitivity */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Scenario Tabs + Headline Output Strip */}
          <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg bg-[#FAF9F6] p-1 border border-[#E6E4DE]">
                {(['Bear', 'Base', 'Bull', 'Custom'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setActiveCase(c);
                      setIsDirty(true);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                      activeCase === c
                        ? 'bg-[#111318] text-white'
                        : 'text-[#52525B] hover:text-[#111318]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono text-[10.5px] font-semibold ${
                  activeSc.clearsTargetMoic
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F766E]'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {activeSc.clearsTargetMoic
                  ? `Clears ${sanitizedInputs.targetFundMoic}x Target MOIC`
                  : activeSc.requiredExitRevenueForTargetMoicCr === null
                    ? `Below ${sanitizedInputs.targetFundMoic}x Target (N/A (EBITDA ≤ 0%))`
                    : `Below ${sanitizedInputs.targetFundMoic}x Target (Needs ₹${activeSc.requiredExitRevenueForTargetMoicCr} cr Exit Rev)`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DE] p-3">
                <div className="text-[9.5px] uppercase text-[#71717A]">Post-Money / Entry Own</div>
                <div className="text-base font-bold text-[#111318] mt-1">
                  ₹{activeSc.postMoneyValuationCr} cr
                </div>
                <div className="text-[10.5px] text-[#52525B]">
                  {activeSc.entryOwnershipPct}% → {activeSc.dilutedOwnershipPct}% dil.
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DE] p-3">
                <div className="text-[9.5px] uppercase text-[#71717A]">Exit Valuation (Y{sanitizedInputs.holdingPeriodYears})</div>
                <div className="text-base font-bold text-[#111318] mt-1">
                  ₹{activeSc.exitValuationCr.toLocaleString('en-IN')} cr
                </div>
                <div className="text-[10.5px] text-[#52525B]">
                  Exit Rev ₹{activeSc.projectedExitRevenueCr} cr
                </div>
              </div>
              <div className="rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] p-3">
                <div className="text-[9.5px] uppercase text-[#0F766E]">Gross Proceeds / MOIC</div>
                <div className="text-base font-bold text-[#0F766E] mt-1">{activeSc.moic}x MOIC</div>
                <div className="text-[10.5px] text-[#065F46]">₹{activeSc.grossProceedsCr} cr proceeds</div>
              </div>
              <div className="rounded-xl bg-[#EFF6FF]/60 border border-[#BFDBFE] p-3">
                <div className="text-[9.5px] uppercase text-[#1D4ED8]">Implied IRR</div>
                <div className="text-base font-bold text-[#1D4ED8] mt-1">{activeSc.irrPct}%</div>
                <div className="text-[10.5px] text-[#1E40AF]">
                  Req Exit Rev:{' '}
                  {activeSc.requiredExitRevenueForTargetMoicCr === null
                    ? 'N/A (EBITDA ≤ 0%)'
                    : `₹${activeSc.requiredExitRevenueForTargetMoicCr} cr`}
                </div>
              </div>
            </div>

            {/* Bear / Base / Bull Comparison Table */}
            <div className="overflow-x-auto pt-1">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4DE] font-mono text-[10px] uppercase text-[#71717A]">
                    <th className="py-2 pr-3">Scenario</th>
                    <th className="py-2 px-2">CAGR</th>
                    <th className="py-2 px-2">Exit Mult</th>
                    <th className="py-2 px-2">Dilution</th>
                    <th className="py-2 px-2">Exit Rev</th>
                    <th className="py-2 px-2">Exit Val</th>
                    <th className="py-2 px-2">MOIC</th>
                    <th className="py-2 pl-2">IRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEE8] font-mono tabular-nums">
                  {computed.scenarios.slice(0, 3).map((sc) => (
                    <tr
                      key={sc.caseName}
                      onClick={() => {
                        setActiveCase(sc.caseName);
                        setIsDirty(true);
                      }}
                      className={`cursor-pointer ${sc.caseName === activeCase ? 'bg-[#FAF9F6] font-semibold' : ''}`}
                    >
                      <td className="py-2 pr-3 font-sans font-semibold text-[#111318]">{sc.caseName}</td>
                      <td className="py-2 px-2">{sc.revenueCagrPct}%</td>
                      <td className="py-2 px-2">{sc.exitMultiple}x</td>
                      <td className="py-2 px-2">{sc.futureDilutionPct}%</td>
                      <td className="py-2 px-2">₹{sc.projectedExitRevenueCr} cr</td>
                      <td className="py-2 px-2">₹{sc.exitValuationCr} cr</td>
                      <td className={`py-2 px-2 font-bold ${sc.clearsTargetMoic ? 'text-[#0F766E]' : 'text-[#B45309]'}`}>
                        {sc.moic}x
                      </td>
                      <td className="py-2 pl-2 text-[#1D4ED8]">{sc.irrPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2D Sensitivity Matrices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[
              {
                sens: computed.cagrVsMultipleSensitivity,
                baseRow: sanitizedInputs.revenueCagrPct,
                baseCol: sanitizedInputs.exitMultiple,
              },
              {
                sens: computed.valuationVsDilutionSensitivity,
                baseRow: sanitizedInputs.preMoneyValuationCr,
                baseCol: sanitizedInputs.futureDilutionPct,
              },
            ].map(({ sens, baseRow, baseCol }, idx) => (
              <section key={`sens-grid-${idx}`} className="rounded-2xl bg-white border border-[#E6E4DE] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#111318]">
                    MOIC Sensitivity: {sens.rowLabel} × {sens.colLabel}
                  </div>
                  <span className="font-mono text-[9.5px] text-[#71717A]">Outlined = Base</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] font-mono text-center border-collapse tabular-nums">
                    <thead>
                      <tr className="text-[#71717A] border-b border-[#E6E4DE]">
                        <th className="py-1.5 px-1.5 text-left">Row \ Col</th>
                        {sens.cols.map((c, cIdx) => {
                          const isBaseCol = Math.abs(c - baseCol) < 0.01;
                          return (
                            <th
                              key={`col-${idx}-${cIdx}-${c}`}
                              className={`py-1.5 px-1.5 ${isBaseCol ? 'text-[#111318] font-bold' : ''}`}
                            >
                              {idx === 0 ? `${c}x` : `${c}%`}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EEE8]">
                      {sens.grid.map((row, rIdx) => {
                        const rowVal = sens.rows[rIdx];
                        const isBaseRow = Math.abs(rowVal - baseRow) < 0.01;
                        return (
                          <tr key={`row-${idx}-${rIdx}-${rowVal}`}>
                            <td
                              className={`py-1.5 px-1.5 text-left font-semibold ${
                                isBaseRow ? 'text-[#0F766E]' : 'text-[#111318]'
                              }`}
                            >
                              {idx === 0 ? `${rowVal}%` : `₹${rowVal}cr`}
                            </td>
                            {row.map((cell, cIdx) => {
                              const isBaseCell =
                                Math.abs(cell.rowValue - baseRow) < 0.01 &&
                                Math.abs(cell.colValue - baseCol) < 0.01;
                              return (
                                <td
                                  key={`cell-${idx}-${rIdx}-${cIdx}`}
                                  title={`Exit Val ₹${cell.exitValuationCr} cr · IRR ${cell.irrPct}%${isBaseCell ? ' · Base Case' : ''}`}
                                  className={`py-1.5 px-1.5 rounded ${
                                    cell.moic >= sanitizedInputs.targetFundMoic
                                      ? 'bg-[#ECFDF5] text-[#0F766E] font-semibold'
                                      : cell.moic >= 3
                                        ? 'bg-[#FFFBEB] text-[#B45309]'
                                        : 'bg-[#FEF2F2]/70 text-[#B91C1C]'
                                  } ${isBaseCell ? 'ring-2 ring-inset ring-[#111318] font-bold' : ''}`}
                                >
                                  {cell.moic}x
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>

          {/* Year-by-Year Projection Schedule */}
          <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-3">
            <div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#111318]">
              {activeSc.caseName} Case — Year-by-Year Revenue &amp; Margin Trajectory
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#E6E4DE] text-[10px] uppercase text-[#71717A]">
                    <th className="py-2 pr-3">Year</th>
                    <th className="py-2 px-3">Revenue (₹ cr)</th>
                    <th className="py-2 px-3">Gross Profit (₹ cr)</th>
                    <th className="py-2 pl-3">Implied EBITDA (₹ cr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEE8]">
                  {activeSc.yearlySchedule.map((row) => (
                    <tr key={row.year}>
                      <td className="py-1.5 pr-3 font-semibold text-[#111318]">Year {row.year}</td>
                      <td className="py-1.5 px-3">₹{row.revenueCr} cr</td>
                      <td className="py-1.5 px-3 text-[#0F766E]">₹{row.grossProfitCr} cr</td>
                      <td className={`py-1.5 pl-3 ${row.ebitdaCr >= 0 ? 'text-[#111318]' : 'text-[#B91C1C]'}`}>
                        ₹{row.ebitdaCr} cr
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
