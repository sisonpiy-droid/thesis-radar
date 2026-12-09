'use client';

// Module 3 — Deal Intelligence (Independent Document-Driven Deal Room)
// Ingests Pitch Decks (PDF/text), MIS Spreadsheets (XLSX/CSV), and Founder Call Notes,
// attaches exact page/slide/sheet/row/cell citations, detects cross-document contradictions,
// evaluates Sauce.vc mandate gates, generates VOI diligence questions & editable Partner Pre-Read.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Calculator,
  CheckCircle2,
  FileOutput,
  FileSpreadsheet,
  FileText,
  FileUp,
  HelpCircle,
  Info,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  DealDocumentKind,
  DealMetricKey,
  DealRoomRecord,
  ExtractedDealMetric,
} from '@/lib/modules/dealIntelligence';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';
import { useAnimeStaggerReveal, useAnimeStateConfirm } from '@/lib/motion/animeMotion';

interface SauceReconciliationTrackSpec {
  key: DealMetricKey;
  label: string;
  gateLabel: string;
  gateValue: number;
  direction: 'min' | 'max' | 'target';
  defaultScaleMax: number;
  isPct?: boolean;
}

const SAUCE_RECONCILIATION_TRACKS: SauceReconciliationTrackSpec[] = [
  {
    key: 'gross_margin_pct',
    label: 'Brand Gross Margin',
    gateLabel: 'Sauce ≥ 50%',
    gateValue: 50,
    direction: 'min',
    defaultScaleMax: 100,
    isPct: true,
  },
  {
    key: 'pre_money_valuation_cr',
    label: 'Pre-Money Valuation',
    gateLabel: 'Sauce ≤ ₹100 cr cap',
    gateValue: 100,
    direction: 'max',
    defaultScaleMax: 140,
  },
  {
    key: 'cac_payback_months',
    label: 'CAC Payback',
    gateLabel: 'Sauce ≤ 12 mo',
    gateValue: 12,
    direction: 'max',
    defaultScaleMax: 24,
  },
  {
    key: 'repeat_rate_12m_pct',
    label: '12m Repeat Rate',
    gateLabel: 'Sauce ≥ 25%',
    gateValue: 25,
    direction: 'min',
    defaultScaleMax: 75,
    isPct: true,
  },
  {
    key: 'annual_revenue_cr',
    label: 'Annualised Revenue',
    gateLabel: 'Sauce ₹500 cr 7Y bar',
    gateValue: 500,
    direction: 'target',
    defaultScaleMax: 500,
  },
];

function computeReq7YrCagrPct(currentCr: number, targetCr = 500): number {
  if (!Number.isFinite(currentCr) || currentCr <= 0 || currentCr >= targetCr) return 0;
  return Math.round((Math.pow(targetCr / currentCr, 1 / 7) - 1) * 1000) / 10;
}

interface DealIntelligenceViewProps {
  launchContext?: CrossModuleLaunchContext;
  orgTheses: ThesisSummaryCard[];
  onNavigateModule: (
    target: 'commercial-signals' | 'financial-modelling' | 'ic-pack' | 'reader',
    ctx: CrossModuleLaunchContext
  ) => void;
}

const BENCHMARK_THESIS_ID = 'ref_indian_kids_toys_2026_12_02';
const BENCHMARK_THESIS_TITLE = "Indian Kids' Toys — Reference Benchmark";

function resolveThesisLabel(thesisId: string, orgTheses: ThesisSummaryCard[]): string | undefined {
  if (!thesisId) return undefined;
  if (thesisId === BENCHMARK_THESIS_ID) return BENCHMARK_THESIS_TITLE;
  return orgTheses.find((t) => t.id === thesisId)?.title;
}

function linesToArray(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
}

export function DealIntelligenceView({
  launchContext,
  orgTheses,
  onNavigateModule,
}: DealIntelligenceViewProps) {
  const [rooms, setRooms] = useState<DealRoomRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(launchContext?.dealId ?? null);
  const [search, setSearch] = useState('');

  // Create Deal Room form
  const [newCompany, setNewCompany] = useState(launchContext?.companyName ?? '');
  const [newSector, setNewSector] = useState('Indian Consumer Brands');
  const [newStage, setNewStage] = useState('Seed');
  const [newThesisId, setNewThesisId] = useState(launchContext?.thesisId ?? '');
  const [creating, setCreating] = useState(false);

  // Document upload / text ingest state
  const [docKind, setDocKind] = useState<DealDocumentKind>('pitch_deck');
  const [docName, setDocName] = useState('');
  const [docText, setDocText] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const [removingDocId, setRemovingDocId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Editable Partner Pre-Read state
  const [takeaway, setTakeaway] = useState('');
  const [strengthsText, setStrengthsText] = useState('');
  const [concernsText, setConcernsText] = useState('');
  const [nextStep, setNextStep] = useState<DealRoomRecord['partnerPreRead']['suggestedNextStep']>(
    'Targeted Diligence First'
  );
  const [roomThesisId, setRoomThesisId] = useState('');
  const [savingPreRead, setSavingPreRead] = useState(false);
  const [refreshingPreRead, setRefreshingPreRead] = useState(false);
  const [preReadSavedTick, setPreReadSavedTick] = useState<number>(0);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const syncedRoomKeyRef = useRef<string | null>(null);
  const dealWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const preReadConfirmRef = useRef<HTMLSpanElement | null>(null);
  const noticeRef = useRef<HTMLDivElement | null>(null);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/deal-intelligence', { cache: 'no-store' });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setNotice({
          tone: 'err',
          text: errJson.error || `Could not load Deal Rooms (HTTP ${res.status}).`,
        });
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data.dealRooms) ? (data.dealRooms as DealRoomRecord[]) : [];
      setRooms(list);
      setSelectedDealId((prev) => {
        if (launchContext?.dealId && list.some((r) => r.id === launchContext.dealId)) {
          return launchContext.dealId;
        }
        if (launchContext?.companyId) {
          const byComp = list.find((r) => r.companyId === launchContext.companyId);
          if (byComp) return byComp.id;
        }
        if (prev && list.some((r) => r.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch {
      setNotice({ tone: 'err', text: 'Could not load Deal Rooms.' });
    } finally {
      setLoading(false);
    }
  }, [launchContext?.companyId, launchContext?.dealId]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (launchContext?.companyName) setNewCompany(launchContext.companyName);
    if (launchContext?.thesisId) setNewThesisId(launchContext.thesisId);
  }, [launchContext?.companyName, launchContext?.thesisId]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.companyName.toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q) ||
        r.stage.toLowerCase().includes(q)
    );
  }, [rooms, search]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedDealId) ?? filteredRooms[0] ?? null,
    [rooms, selectedDealId, filteredRooms]
  );

  const isPreReadDirty = useMemo(() => {
    if (!selectedRoom) return false;
    const savedStrengths = (selectedRoom.partnerPreRead.strengths ?? []).join('\n');
    const savedConcerns = (selectedRoom.partnerPreRead.concerns ?? []).join('\n');
    return (
      takeaway !== selectedRoom.partnerPreRead.executiveTakeaway ||
      nextStep !== selectedRoom.partnerPreRead.suggestedNextStep ||
      strengthsText !== savedStrengths ||
      concernsText !== savedConcerns ||
      roomThesisId !== (selectedRoom.linkedThesisId ?? '')
    );
  }, [selectedRoom, takeaway, nextStep, strengthsText, concernsText, roomThesisId]);

  const syncEditorFromRoom = useCallback((room: DealRoomRecord) => {
    setTakeaway(room.partnerPreRead.executiveTakeaway);
    setStrengthsText((room.partnerPreRead.strengths ?? []).join('\n'));
    setConcernsText((room.partnerPreRead.concerns ?? []).join('\n'));
    setNextStep(room.partnerPreRead.suggestedNextStep);
    setRoomThesisId(room.linkedThesisId ?? '');
    syncedRoomKeyRef.current = `${room.id}:${room.version}`;
  }, []);

  useEffect(() => {
    if (!selectedRoom) return;
    const roomKey = `${selectedRoom.id}:${selectedRoom.version}`;
    const prevId = syncedRoomKeyRef.current?.split(':')[0];
    if (prevId !== selectedRoom.id) {
      syncEditorFromRoom(selectedRoom);
    } else if (syncedRoomKeyRef.current !== roomKey && !isPreReadDirty) {
      syncEditorFromRoom(selectedRoom);
    }
  }, [selectedRoom, isPreReadDirty, syncEditorFromRoom]);

  // Browser tab unload guard when Partner Pre-Read has unsaved edits
  useEffect(() => {
    if (!isPreReadDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isPreReadDirty]);

  function handleSelectRoom(nextId: string) {
    if (nextId === selectedRoom?.id) return;
    if (
      isPreReadDirty &&
      typeof window !== 'undefined' &&
      !window.confirm('You have unsaved Partner Pre-Read changes. Switch Deal Rooms and discard them?')
    ) {
      return;
    }
    setSelectedDealId(nextId);
    setPreReadSavedTick(0);
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!newCompany.trim()) return;
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/deal-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          companyId: newCompany.trim() === launchContext?.companyName ? launchContext.companyId : undefined,
          companyName: newCompany.trim(),
          sector: newSector.trim() || 'Indian Consumer Brands',
          stage: newStage,
          linkedThesisId: newThesisId || undefined,
          linkedThesisTitle: resolveThesisLabel(newThesisId, orgTheses),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `Could not open Deal Room (HTTP ${res.status}).` });
        return;
      }
      const room = json.dealRoom as DealRoomRecord;
      setRooms((prev) => [room, ...prev.filter((r) => r.id !== room.id)]);
      setSelectedDealId(room.id);
      syncEditorFromRoom(room);
      setNewCompany('');
      setNotice({
        tone: 'ok',
        text: `Deal Room ready for ${room.companyName}. Upload Pitch Deck, MIS, DOCX, or Call Notes below.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error creating Deal Room.' });
    } finally {
      setCreating(false);
    }
  }

  async function handleFileUpload(file: File) {
    if (!selectedRoom) return;
    if (file.size === 0) {
      setNotice({ tone: 'err', text: 'Selected file is empty (0 bytes).' });
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setNotice({ tone: 'err', text: 'File exceeds the 12 MB maximum upload limit.' });
      return;
    }
    setIngesting(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.set('dealId', selectedRoom.id);
      fd.set('kind', docKind);
      fd.set('expectedVersion', String(selectedRoom.version));
      fd.set('file', file);
      const res = await fetch('/api/deal-intelligence', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `File upload failed (HTTP ${res.status}).` });
        return;
      }
      const updated = json.dealRoom as DealRoomRecord;
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (json.needsOcr || json.warning) {
        setNotice({
          tone: 'warn',
          text:
            json.warning ||
            `${file.name} appears to be a scanned/image-only PDF (0 extractable text). Run OCR or upload text/XLSX/DOCX.`,
        });
      } else {
        setNotice({
          tone: json.deduplicated ? 'warn' : 'ok',
          text: json.deduplicated
            ? `${file.name} was already ingested into this Deal Room (duplicate processing prevented).`
            : `Processed ${file.name}: extracted ${json.newlyExtractedCount} cited metric(s), ${updated.contradictions.length} contradiction(s) flagged.`,
        });
      }
    } catch {
      setNotice({ tone: 'err', text: 'Network error uploading file.' });
    } finally {
      setIngesting(false);
    }
  }

  async function handleTextIngest(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoom || !docText.trim()) return;
    setIngesting(true);
    setNotice(null);
    try {
      const defaultFileName =
        docKind === 'pitch_deck'
          ? 'Pitch-Deck-Excerpt.txt'
          : docKind === 'mis_spreadsheet'
            ? 'Monthly-MIS-Extract.csv'
            : 'Founder-Call-Notes.txt';
      const res = await fetch('/api/deal-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ingest_text',
          dealId: selectedRoom.id,
          expectedVersion: selectedRoom.version,
          kind: docKind,
          name: docName.trim() || defaultFileName,
          rawText: docText.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `Document processing failed (HTTP ${res.status}).` });
        return;
      }
      const updated = json.dealRoom as DealRoomRecord;
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setDocText('');
      setDocName('');
      setNotice({
        tone: json.deduplicated ? 'warn' : 'ok',
        text: json.deduplicated
          ? 'Identical document content already processed (idempotent dedup).'
          : `Extracted ${json.newlyExtractedCount} cited metric(s); ${updated.contradictions.length} contradiction(s) detected.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error processing notes.' });
    } finally {
      setIngesting(false);
    }
  }

  async function handleRemoveDocument(documentId: string, documentName: string) {
    if (!selectedRoom) return;
    setRemovingDocId(documentId);
    setNotice(null);
    try {
      const res = await fetch('/api/deal-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_document',
          dealId: selectedRoom.id,
          documentId,
          expectedVersion: selectedRoom.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `Failed to remove document (HTTP ${res.status}).` });
        return;
      }
      const updated = json.dealRoom as DealRoomRecord;
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setNotice({
        tone: 'ok',
        text: `Removed "${documentName}" and recalculated metrics, contradictions & mandate gates (v${updated.version}).`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error removing document.' });
    } finally {
      setRemovingDocId(null);
    }
  }

  async function handleSavePreRead() {
    if (!selectedRoom) return;
    setSavingPreRead(true);
    setNotice(null);
    try {
      const res = await fetch('/api/deal-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_preread',
          dealId: selectedRoom.id,
          expectedVersion: selectedRoom.version,
          executiveTakeaway: takeaway,
          strengths: linesToArray(strengthsText),
          concerns: linesToArray(concernsText),
          suggestedNextStep: nextStep,
          linkedThesisId: roomThesisId || null,
          linkedThesisTitle: roomThesisId ? resolveThesisLabel(roomThesisId, orgTheses) ?? null : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `Failed to save Partner Pre-Read (HTTP ${res.status}).` });
        return;
      }
      const updated = json.dealRoom as DealRoomRecord;
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      syncEditorFromRoom(updated);
      setPreReadSavedTick((t) => t + 1);
      setNotice({ tone: 'ok', text: `Partner Pre-Read & thesis link saved (v${updated.version}).` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving Partner Pre-Read.' });
    } finally {
      setSavingPreRead(false);
    }
  }

  async function handleRefreshPreRead() {
    if (!selectedRoom) return;
    if (
      isPreReadDirty &&
      typeof window !== 'undefined' &&
      !window.confirm('Refreshing the auto-synthesised Partner Pre-Read will replace your manual edits. Continue?')
    ) {
      return;
    }
    setRefreshingPreRead(true);
    setNotice(null);
    try {
      const res = await fetch('/api/deal-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'refresh_preread',
          dealId: selectedRoom.id,
          expectedVersion: selectedRoom.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `Failed to refresh Pre-Read (HTTP ${res.status}).` });
        return;
      }
      const updated = json.dealRoom as DealRoomRecord;
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      syncEditorFromRoom(updated);
      setNotice({ tone: 'ok', text: `Partner Pre-Read re-synthesised from latest documents (v${updated.version}).` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error refreshing Partner Pre-Read.' });
    } finally {
      setRefreshingPreRead(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (ingesting || !selectedRoom) return;
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      void handleFileUpload(droppedFile);
    }
  }

  const authoritativeIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedRoom?.authoritativeMetrics) return ids;
    for (const metric of Object.values(selectedRoom.authoritativeMetrics)) {
      if (metric?.id) ids.add(metric.id);
    }
    return ids;
  }, [selectedRoom?.authoritativeMetrics]);

  const trippedKillFlags = useMemo(
    () => (selectedRoom?.killFlags ?? []).filter((k) => k.state === 'tripped'),
    [selectedRoom?.killFlags]
  );

  const reconciliationTracks = useMemo(() => {
    if (!selectedRoom) return [];
    const metrics = selectedRoom.extractedMetrics ?? [];
    if (metrics.length === 0) return [];

    const docTime = new Map((selectedRoom.documents ?? []).map((d) => [d.id, d.uploadedAt || '']));
    const pickLatestForKind = (
      candidates: ExtractedDealMetric[],
      kind: DealDocumentKind
    ): ExtractedDealMetric | undefined => {
      const matching = candidates.filter((m) => m.citation.documentKind === kind);
      if (matching.length === 0) return undefined;
      return [...matching].sort((a, b) => {
        const tA = docTime.get(a.citation.documentId) ?? '';
        const tB = docTime.get(b.citation.documentId) ?? '';
        return tB.localeCompare(tA);
      })[0];
    };

    return SAUCE_RECONCILIATION_TRACKS.flatMap((spec) => {
      const keyMetrics = metrics.filter((m) => m.metricKey === spec.key && Number.isFinite(m.value));
      if (keyMetrics.length === 0) return [];

      const misMetric = pickLatestForKind(keyMetrics, 'mis_spreadsheet');
      const deckMetric = pickLatestForKind(keyMetrics, 'pitch_deck');
      const otherMetric =
        pickLatestForKind(keyMetrics, 'founder_call_notes') ??
        pickLatestForKind(keyMetrics, 'other');
      const authMetric =
        selectedRoom.authoritativeMetrics?.[spec.key] ?? misMetric ?? deckMetric ?? otherMetric ?? keyMetrics[0];

      const contradiction = (selectedRoom.contradictions ?? []).find((c) => c.metricKey === spec.key);
      const observedVals = [misMetric?.value, deckMetric?.value, !misMetric && !deckMetric ? otherMetric?.value : undefined]
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const maxVal = Math.max(...observedVals, 0);

      let scaleMax = spec.defaultScaleMax;
      let showGateMarkerOnTrack = true;
      if (spec.direction === 'target') {
        if (maxVal < 250) {
          scaleMax = Math.max(maxVal * 1.35, 25);
          showGateMarkerOnTrack = false;
        } else {
          scaleMax = Math.max(spec.gateValue * 1.15, maxVal * 1.15);
        }
      } else {
        const rawMax = Math.max(spec.defaultScaleMax, maxVal * 1.18, spec.gateValue * 1.25);
        scaleMax = spec.isPct && maxVal <= 100 ? Math.min(100, rawMax) : rawMax;
      }

      const toPct = (v: number) => Math.max(2, Math.min(98, (Math.max(0, v) / Math.max(1e-6, scaleMax)) * 100));
      const gatePct = showGateMarkerOnTrack ? toPct(spec.gateValue) : 100;
      const misPct = misMetric ? toPct(misMetric.value) : null;
      const deckPct = deckMetric ? toPct(deckMetric.value) : null;
      const otherPct = !misMetric && !deckMetric && otherMetric ? toPct(otherMetric.value) : null;

      let statusTone: 'pass' | 'fail' | 'conflict' = 'pass';
      let statusLabel = 'Clears Gate';
      const req7YrCagr = spec.key === 'annual_revenue_cr' ? computeReq7YrCagrPct(authMetric.value, spec.gateValue) : null;

      if (contradiction) {
        statusTone = 'conflict';
        statusLabel = `Conflict · ${Math.round(contradiction.deltaPct)}% Δ`;
      } else if (spec.direction === 'min') {
        const passes = authMetric.value >= spec.gateValue;
        statusTone = passes ? 'pass' : 'fail';
        statusLabel = passes ? 'Clears Gate' : 'Below Gate';
      } else if (spec.direction === 'max') {
        const passes = authMetric.value <= spec.gateValue;
        statusTone = passes ? 'pass' : 'fail';
        statusLabel = passes ? 'Within Cap' : 'Above Cap';
      } else {
        const cagrVal = req7YrCagr ?? 0;
        statusTone = cagrVal > 125 ? 'fail' : 'pass';
        statusLabel = authMetric.value >= spec.gateValue ? 'At ₹500 cr Bar' : `${cagrVal}% 7Y CAGR`;
      }

      return [
        {
          spec,
          misMetric,
          deckMetric,
          otherMetric: !misMetric && !deckMetric ? otherMetric : undefined,
          authMetric,
          contradiction,
          misPct,
          deckPct,
          otherPct,
          gatePct,
          showGateMarkerOnTrack,
          statusTone,
          statusLabel,
          req7YrCagr,
        },
      ];
    });
  }, [selectedRoom]);

  useAnimeStaggerReveal(dealWorkspaceRef, '[data-motion-deal]', [selectedRoom?.id ?? ''], {
    y: 7,
    duration: 320,
    staggerMs: 38,
  });

  useAnimeStateConfirm(preReadConfirmRef, preReadSavedTick > 0 ? preReadSavedTick : null);
  useAnimeStateConfirm(noticeRef, notice ? `${notice.tone}:${notice.text}` : null);

  return (
    <div className="space-y-6">
      {/* Module Header & New Standalone / Linked Deal Room Creator */}
      <header className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#1D4ED8] font-semibold">
              <Briefcase className="h-3.5 w-3.5 shrink-0" />
              <span>03 · Deal Intelligence</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-[30px] font-medium tracking-[-0.02em] leading-[1.15] text-[#111318]">
              Deal Intelligence
            </h1>
            <p className="max-w-[66ch] text-[13.5px] text-[#52525B] leading-relaxed">
              Ingest pitch decks, MIS spreadsheets, and founder call notes to reconcile cited metrics, flag contradictions, and draft Partner Pre-Reads.
            </p>
          </div>
          <span className="self-start px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[11px] tabular-nums text-[#3F3F46] shrink-0">
            {rooms.length} Active Deal Room{rooms.length === 1 ? '' : 's'}
          </span>
        </div>

        <form
          onSubmit={(e) => void handleCreateRoom(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-3 border-t border-[#EEECE6]"
        >
          <div className="lg:col-span-4">
            <label htmlFor="di-new-company" className="sr-only">
              Startup name to open Deal Room
            </label>
            <input
              id="di-new-company"
              type="text"
              required
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="Startup name to open Deal Room..."
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="di-new-sector" className="sr-only">
              Sector
            </label>
            <input
              id="di-new-sector"
              type="text"
              value={newSector}
              onChange={(e) => setNewSector(e.target.value)}
              placeholder="Sector"
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="di-new-stage" className="sr-only">
              Stage
            </label>
            <select
              id="di-new-stage"
              value={newStage}
              onChange={(e) => setNewStage(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318]"
            >
              <option value="Pre-Seed">Pre-Seed</option>
              <option value="Seed">Seed</option>
              <option value="Pre-Series A">Pre-Series A</option>
              <option value="Series A">Series A</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="di-new-thesis" className="sr-only">
              Link parent thesis
            </label>
            <select
              id="di-new-thesis"
              value={newThesisId}
              onChange={(e) => setNewThesisId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318]"
            >
              <option value="">Standalone (No Thesis)</option>
              <option value={BENCHMARK_THESIS_ID}>Indian Kids&apos; Toys (Benchmark)</option>
              {orgTheses.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title.slice(0, 38)}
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
            Open Deal Room
          </button>
        </form>
      </header>

      {notice && (
        <div
          ref={noticeRef}
          role="status"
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
        {/* Deal Room Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-4 sm:p-5 space-y-3">
          <div className="relative">
            <label htmlFor="di-search-rooms" className="sr-only">
              Search deal rooms
            </label>
            <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              id="di-search-rooms"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deal rooms..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>

          {loading ? (
            <div className="py-10 px-6 text-center text-xs text-[#71717A]">Loading Deal Rooms...</div>
          ) : filteredRooms.length === 0 ? (
            <div className="py-10 px-6 text-center text-xs text-[#71717A] space-y-2.5">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <Briefcase className="h-4 w-4" />
              </div>
              <div className="font-semibold text-[#111318]">No Deal Rooms yet</div>
              <div className="text-[11.5px] leading-relaxed">
                Create a standalone Deal Room above or launch one from Thesis Tracker.
              </div>
            </div>
          ) : (
            <div className="space-y-2 max-h-[680px] overflow-y-auto">
              {filteredRooms.map((rm) => {
                const active = rm.id === selectedRoom?.id;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => handleSelectRoom(rm.id)}
                    className={`w-full text-left rounded-xl border p-3 transition-colors duration-[140ms] interactive-press ${
                      active
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-[#FAF9F6] hover:bg-[#FAF9F5] hover:border-[#D6D3CC] text-[#111318] border-[#E7E5E0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{rm.companyName}</span>
                      <span className="font-mono text-[10px] tabular-nums opacity-75">v{rm.version}</span>
                    </div>
                    <div className={`text-[10.5px] mt-0.5 truncate tabular-nums ${active ? 'text-white/70' : 'text-[#71717A]'}`}>
                      {rm.stage} · {rm.documents.length} docs · {rm.extractedMetrics.length} metrics
                    </div>
                    {rm.contradictions.length > 0 && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] font-mono text-[9.5px] font-semibold tabular-nums">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {rm.contradictions.length} Contradiction{rm.contradictions.length > 1 ? 's' : ''}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Deal Room Workspace */}
        <div ref={dealWorkspaceRef} className="lg:col-span-9 space-y-5 min-w-0">
          {!selectedRoom ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D6D3CC] shadow-[0_1px_2px_rgba(17,19,24,0.03)] py-10 px-6 text-center space-y-3">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <Briefcase className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-[#111318]">Select or Open a Deal Room</div>
              <p className="text-xs text-[#71717A] max-w-md mx-auto leading-relaxed">
                Upload a Pitch Deck (PDF/DOCX), MIS Excel/CSV, and Founder Call Notes to extract cited unit economics, catch contradictions, check Sauce.vc gates, and generate a Partner Pre-Read.
              </p>
            </div>
          ) : (
            <div key={selectedRoom.id} className="space-y-5 tab-content-enter">
              {/* Deal Room Header + Cross-Module Handoffs */}
              <section data-motion-deal className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl sm:text-2xl font-medium tracking-[-0.015em] text-[#111318]">
                        {selectedRoom.companyName}
                      </h2>
                      <span className="px-2 py-0.5 rounded-md bg-[#F4F2EC] border border-[#E7E5E0] font-mono text-[10px] text-[#3F3F46]">
                        {selectedRoom.stage} · {selectedRoom.sector}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#71717A]">
                        v{selectedRoom.version} · {selectedRoom.documents.length}/30 doc(s)
                      </span>
                      {selectedRoom.processingStatus === 'needs_ocr' && (
                        <span className="px-2 py-0.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] font-mono text-[10px] font-semibold text-[#B45309]">
                          OCR Needed
                        </span>
                      )}
                    </div>
                    {selectedRoom.linkedThesisTitle && (
                      <div className="text-xs text-[#1D4ED8] mt-1">
                        Linked Thesis: {selectedRoom.linkedThesisTitle}
                      </div>
                    )}
                  </div>

                  {/* Cross-Module Contextual Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {selectedRoom.linkedThesisId && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateModule('reader', { thesisId: selectedRoom.linkedThesisId! })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[11px] font-medium text-[#1D4ED8] interactive-press"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        Compare with Thesis
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('commercial-signals', {
                          companyId: selectedRoom.companyId,
                          companyName: selectedRoom.companyName,
                          thesisId: selectedRoom.linkedThesisId ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[11px] font-medium text-[#111318] interactive-press"
                    >
                      <Radio className="h-3.5 w-3.5 text-[#0F766E]" />
                      Commercial Signals
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('financial-modelling', {
                          companyId: selectedRoom.companyId,
                          companyName: selectedRoom.companyName,
                          thesisId: selectedRoom.linkedThesisId ?? null,
                          dealId: selectedRoom.id,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[11px] font-medium text-[#111318] interactive-press"
                    >
                      <Calculator className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      Send Metrics to Model
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('ic-pack', {
                          companyId: selectedRoom.companyId,
                          companyName: selectedRoom.companyName,
                          thesisId: selectedRoom.linkedThesisId ?? null,
                          dealId: selectedRoom.id,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-medium interactive-press"
                    >
                      <FileOutput className="h-3.5 w-3.5" />
                      Generate IC Pack
                    </button>
                  </div>
                </div>
              </section>

              {/* Document Upload & Text Ingestion Dock */}
              <section data-motion-deal className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#111318] flex items-center gap-1.5">
                    <FileUp className="h-3.5 w-3.5 shrink-0" />
                    Ingest Deal Documents (PDF/DOCX · XLSX/CSV MIS · Call Notes)
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Document type">
                    {(
                      [
                        ['pitch_deck', 'Pitch Deck'],
                        ['mis_spreadsheet', 'MIS Sheet'],
                        ['founder_call_notes', 'Founder Call Notes'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={docKind === k}
                        onClick={() => setDocKind(k)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border interactive-press ${
                          docKind === k
                            ? 'bg-[#111318] text-white border-[#111318]'
                            : 'bg-[#FAF9F6] text-[#52525B] border-[#E7E5E0] hover:border-[#C8C4BA]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                  {/* Direct Drag-and-Drop / Keyboard-Accessible File Picker */}
                  <label
                    htmlFor="di-file-upload"
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!isDragging) setIsDragging(true);
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setIsDragging(false);
                      }
                    }}
                    onDrop={handleDrop}
                    className={`md:col-span-5 rounded-xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-all duration-150 focus-within:ring-2 focus-within:ring-[#111318] focus-within:ring-offset-1 ${
                      isDragging
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] scale-[1.015] shadow-sm ring-2 ring-[#1D4ED8]/15'
                        : 'border-[#D6D3CC] bg-[#FAF9F6] hover:border-[#111318] hover:bg-[#FAF9F5]'
                    }`}
                  >
                    <FileSpreadsheet
                      className={`h-6 w-6 transition-transform duration-150 ${
                        isDragging ? 'text-[#1D4ED8] scale-105' : 'text-[#52525B]'
                      }`}
                    />
                    <div className="text-xs font-medium text-[#111318]">
                      {isDragging ? 'Drop file to ingest' : 'Drop or click to upload Deal Document'}
                    </div>
                    <div className="text-[10.5px] text-[#71717A]">
                      Max 12 MB · Accepted: <span className="font-mono">.pdf, .xlsx, .docx, .csv, .txt, .md</span>
                    </div>
                    <div className="text-[10px] text-[#71717A]">
                      Parsed server-side with exact Slide/Page, Sheet!Cell &amp; Paragraph citations
                    </div>
                    <input
                      id="di-file-upload"
                      type="file"
                      accept=".pdf,.xlsx,.docx,.csv,.txt,.md"
                      disabled={ingesting}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>

                  {/* Paste Notes / Deck / MIS Text */}
                  <form onSubmit={(e) => void handleTextIngest(e)} className="md:col-span-7 space-y-2.5">
                    <div>
                      <label htmlFor="di-doc-label" className="sr-only">
                        Document label
                      </label>
                      <input
                        id="di-doc-label"
                        type="text"
                        value={docName}
                        onChange={(e) => setDocName(e.target.value)}
                        placeholder="Document label (e.g. Seed-Deck-v3.pdf or Q3-MIS.csv)"
                        className="w-full px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs transition-colors focus:outline-none focus:border-[#111318]"
                      />
                    </div>
                    <div>
                      <label htmlFor="di-doc-text" className="sr-only">
                        Paste slide text, MIS rows, or founder call notes
                      </label>
                      <textarea
                        id="di-doc-text"
                        rows={3}
                        value={docText}
                        onChange={(e) => setDocText(e.target.value)}
                        placeholder="Or paste slide text / MIS rows / founder call notes (e.g. Slide 6: Annualised Revenue ₹18 cr, Brand Gross Margin 58%, 12m Repeat Rate 34%, CAC Payback 9 months, Pre-Money Valuation ₹65 cr)..."
                        className="w-full px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs transition-colors focus:outline-none focus:border-[#111318]"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={ingesting || !docText.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium disabled:opacity-50 interactive-press"
                      >
                        {ingesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                        Extract &amp; Reconcile
                      </button>
                    </div>
                  </form>
                </div>

                {/* Uploaded Documents List with Remove Action */}
                {selectedRoom.documents.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-[#EEECE6]">
                    {selectedRoom.documents.map((d) => (
                      <div
                        key={d.id}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-2 ${
                          d.needsOcr
                            ? 'bg-[#FFFBEB] border-[#FDE68A]'
                            : 'bg-[#FAF9F6] border-[#E7E5E0]'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5 text-[#52525B] shrink-0" />
                        <span className="font-medium text-[#111318]">{d.name}</span>
                        <span className="font-mono text-[9.5px] uppercase tabular-nums text-[#71717A]">
                          {d.kind.replace(/_/g, ' ')} · {d.pageOrSheetCount}p
                        </span>
                        {d.needsOcr && (
                          <span
                            title={d.warning || 'Scanned PDF requires OCR'}
                            className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-mono text-[9px] font-semibold"
                          >
                            Needs OCR
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={removingDocId === d.id}
                          onClick={() => void handleRemoveDocument(d.id, d.name)}
                          aria-label={`Remove document ${d.name}`}
                          title={`Remove ${d.name}`}
                          className="ml-0.5 p-0.5 rounded text-[#71717A] hover:text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50 interactive-press"
                        >
                          {removingDocId === d.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Contradictions Alert Banner */}
              {selectedRoom.contradictions.length > 0 && (
                <section data-motion-deal className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#B91C1C] flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Contradictions &amp; Arithmetic Inconsistencies Detected ({selectedRoom.contradictions.length})
                  </div>
                  <div className="space-y-2.5">
                    {selectedRoom.contradictions.map((c) => (
                      <div key={c.id} className="rounded-xl bg-white border border-[#FECACA] p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#991B1B]">{c.metricLabel}</span>
                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C]">
                            {c.severity} severity
                          </span>
                        </div>
                        <p className="text-[11px] text-[#7F1D1D]">{c.summary}</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div className="rounded-lg bg-[#FAF9F6] p-2.5 border border-[#E7E5E0]">
                            <div className="font-mono text-[10px] text-[#71717A]">
                              {c.claimA.source} · {c.claimA.location}
                            </div>
                            <div className="text-sm font-bold font-mono tabular-nums text-[#111318] mt-0.5">{c.claimA.value}</div>
                            <p className="text-[11px] text-[#52525B] line-clamp-2 mt-0.5">&ldquo;{c.claimA.excerpt}&rdquo;</p>
                          </div>
                          <div className="rounded-lg bg-[#FAF9F6] p-2.5 border border-[#E7E5E0]">
                            <div className="font-mono text-[10px] text-[#71717A]">
                              {c.claimB.source} · {c.claimB.location}
                            </div>
                            <div className="text-sm font-bold font-mono tabular-nums text-[#111318] mt-0.5">{c.claimB.value}</div>
                            <p className="text-[11px] text-[#52525B] line-clamp-2 mt-0.5">&ldquo;{c.claimB.excerpt}&rdquo;</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Non-Contradiction Reconciliation Notes (Period / Projection / Scope Deltas) */}
              {(selectedRoom.reconciliationNotes?.length ?? 0) > 0 && (
                <section data-motion-deal className="rounded-2xl bg-[#EFF6FF]/70 border border-[#BFDBFE] p-4 space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#1E40AF] flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    Period / Basis / Scope Reconciliation Notes ({selectedRoom.reconciliationNotes!.length})
                  </div>
                  <div className="space-y-1.5 text-xs text-[#1E3A8A]">
                    {selectedRoom.reconciliationNotes!.map((note) => (
                      <div key={note.id} className="rounded-lg bg-white/85 border border-[#DBEAFE] px-3 py-2 text-[11px]">
                        {note.summary}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Metric Reconciliation & Sauce Threshold Visual Strip (purely real extracted figures) */}
              {(selectedRoom.extractedMetrics.length > 0 || selectedRoom.contradictions.length > 0) && (
                <section
                  data-motion-deal
                  aria-label="Metric Reconciliation and Sauce Mandate Threshold Strip"
                  className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#71717A]">
                        Visual Financial Reconciliation · Sauce Mandate Gates
                      </div>
                      <h3 className="font-display text-sm font-semibold text-[#111318] mt-0.5">
                        Metric Reconciliation &amp; Sauce Threshold Strip
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#52525B]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E] ring-2 ring-white shadow-sm" />
                        MIS (Authoritative)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1D4ED8] ring-2 ring-white shadow-sm" />
                        Pitch Deck
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-block w-0.5 h-3 bg-[#B45309]" />
                        Sauce Gate
                      </span>
                    </div>
                  </div>

                  {reconciliationTracks.length === 0 ? (
                    <div className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] px-3.5 py-2.5 text-xs text-[#52525B] tabular-nums flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {selectedRoom.extractedMetrics.length} extracted metric(s) and{' '}
                        {selectedRoom.contradictions.length} contradiction(s) logged — upload Pitch Deck or MIS figures for Gross Margin, Pre-Money Valuation, CAC Payback, 12m Repeat, or Annualised Revenue to plot Sauce mandate tracks.
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {reconciliationTracks.map((t) => {
                        const hasBoth = t.misPct !== null && t.deckPct !== null;
                        const spanLeft = hasBoth ? Math.min(t.misPct!, t.deckPct!) : 0;
                        const spanWidth = hasBoth ? Math.max(0.8, Math.abs(t.misPct! - t.deckPct!)) : 0;
                        const toneCls =
                          t.statusTone === 'conflict'
                            ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                            : t.statusTone === 'pass'
                              ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                              : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';

                        return (
                          <div
                            key={t.spec.key}
                            className={`rounded-xl border p-3.5 space-y-2 transition-colors duration-[140ms] ${
                              t.contradiction
                                ? 'bg-[#FEF2F2]/35 border-[#FECACA]'
                                : 'bg-[#FAF9F6] border-[#E7E5E0] hover:border-[#D6D3CC]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-semibold text-[#111318] truncate">
                                  {t.spec.label}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold tabular-nums shrink-0 ${toneCls}`}
                                >
                                  {t.statusLabel}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums shrink-0">
                                {t.misMetric && (
                                  <span
                                    className="font-semibold text-[#0F766E]"
                                    title={`MIS: ${t.misMetric.citation.documentName} · ${t.misMetric.citation.location}`}
                                  >
                                    MIS {t.misMetric.formattedValue}
                                  </span>
                                )}
                                {t.deckMetric && (
                                  <span
                                    className="font-semibold text-[#1D4ED8]"
                                    title={`Pitch Deck: ${t.deckMetric.citation.documentName} · ${t.deckMetric.citation.location}`}
                                  >
                                    Deck {t.deckMetric.formattedValue}
                                  </span>
                                )}
                                {t.otherMetric && (
                                  <span
                                    className="font-semibold text-[#3F3F46]"
                                    title={`Notes: ${t.otherMetric.citation.documentName} · ${t.otherMetric.citation.location}`}
                                  >
                                    {t.otherMetric.formattedValue}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Comparative Horizontal Range Track */}
                            <div className="relative h-6 flex items-center">
                              <div className="relative w-full h-2 rounded-full bg-[#E7E5DF] overflow-hidden">
                                {/* Shaded Sauce Pass Zone */}
                                {t.showGateMarkerOnTrack && t.spec.direction === 'min' && (
                                  <div
                                    className="absolute inset-y-0 bg-[#0F766E]/15"
                                    style={{ left: `${t.gatePct}%`, right: 0 }}
                                  />
                                )}
                                {t.showGateMarkerOnTrack && t.spec.direction === 'max' && (
                                  <div
                                    className="absolute inset-y-0 left-0 bg-[#0F766E]/15"
                                    style={{ width: `${t.gatePct}%` }}
                                  />
                                )}
                                {/* Pitch Deck vs MIS Discrepancy Span */}
                                {hasBoth && (
                                  <div
                                    className={`absolute inset-y-0 rounded-full ${
                                      t.contradiction ? 'bg-[#DC2626]/70' : 'bg-[#1D4ED8]/45'
                                    }`}
                                    style={{ left: `${spanLeft}%`, width: `${spanWidth}%` }}
                                  />
                                )}
                              </div>

                              {/* Sauce Mandate Gate Hairline Marker */}
                              {t.showGateMarkerOnTrack && (
                                <div
                                  title={t.spec.gateLabel}
                                  className="absolute top-0.5 bottom-0.5 w-0.5 bg-[#B45309] pointer-events-none"
                                  style={{ left: `${t.gatePct}%` }}
                                />
                              )}

                              {/* Pitch Deck Value Dot */}
                              {t.deckPct !== null && t.deckMetric && (
                                <div
                                  title={`Pitch Deck: ${t.deckMetric.formattedValue} (${t.deckMetric.citation.documentName} · ${t.deckMetric.citation.location})`}
                                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full bg-[#1D4ED8] border-2 border-white shadow-sm"
                                  style={{ left: `${t.deckPct}%` }}
                                />
                              )}

                              {/* MIS Value Dot (placed above Deck dot if equal) */}
                              {t.misPct !== null && t.misMetric && (
                                <div
                                  title={`MIS: ${t.misMetric.formattedValue} (${t.misMetric.citation.documentName} · ${t.misMetric.citation.location})`}
                                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full bg-[#0F766E] border-2 border-white shadow-sm"
                                  style={{ left: `${t.misPct}%` }}
                                />
                              )}

                              {/* Call Notes / Other Source Dot */}
                              {t.otherPct !== null && t.otherMetric && (
                                <div
                                  title={`Extracted: ${t.otherMetric.formattedValue} (${t.otherMetric.citation.documentName} · ${t.otherMetric.citation.location})`}
                                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full bg-[#52525B] border-2 border-white shadow-sm"
                                  style={{ left: `${t.otherPct}%` }}
                                />
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] tabular-nums text-[#71717A]">
                              <span className="text-[#92400E] font-medium">
                                {t.spec.gateLabel}
                                {!t.showGateMarkerOnTrack && t.req7YrCagr !== null
                                  ? ` → ${t.req7YrCagr}% CAGR needed`
                                  : ''}
                              </span>
                              <span className="truncate max-w-[60%]">
                                {[
                                  t.misMetric ? `MIS: ${t.misMetric.citation.location}` : null,
                                  t.deckMetric ? `Deck: ${t.deckMetric.citation.location}` : null,
                                  t.otherMetric ? `${t.otherMetric.citation.location}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Cited Financial Metrics + Sauce Mandate Gate Matrix */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Extracted Metrics with Exact Citations & Qualifiers */}
                <section data-motion-deal className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#111318]">
                    Cited Extracted Metrics ({selectedRoom.extractedMetrics.length})
                  </div>
                  {selectedRoom.extractedMetrics.length === 0 ? (
                    <div className="py-10 px-6 text-center space-y-2">
                      <p className="text-xs text-[#71717A] leading-relaxed">
                        No metrics extracted yet. Upload a Pitch Deck, MIS spreadsheet, DOCX, or Call Notes above.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EEECE6]">
                      {selectedRoom.extractedMetrics.map((m) => {
                        const isAuth = authoritativeIds.has(m.id);
                        return (
                          <div
                            key={m.id}
                            className="py-2.5 px-2 -mx-2 rounded-lg transition-colors duration-[140ms] hover:bg-[#FAF9F5] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-medium text-[#111318] truncate">{m.label}</span>
                                {isAuth && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] font-mono text-[9px] uppercase shrink-0">
                                    Authoritative
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-sm font-bold text-[#111318] tabular-nums shrink-0">
                                {m.formattedValue}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] font-mono">
                                {m.citation.documentName} · {m.citation.location}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#F4F2EC] text-[#52525B] font-mono">
                                {m.epistemicTag.replace(/_/g, ' ')}
                              </span>
                              {m.period && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[#3F3F46] font-mono tabular-nums">
                                  {m.period}
                                </span>
                              )}
                              {m.basis && (
                                <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#92400E] font-mono uppercase">
                                  {m.basis}
                                </span>
                              )}
                              {m.scope && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F5F3FF] text-[#5B21B6] font-mono uppercase">
                                  {m.scope}
                                </span>
                              )}
                              {m.rawCurrency === 'USD' && (
                                <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] font-mono">
                                  USD
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-[#71717A] line-clamp-2">
                              &ldquo;{m.citation.verbatimExcerpt}&rdquo;
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {selectedRoom.missingMetrics.length > 0 && (
                    <div className="pt-3 border-t border-[#EEECE6] space-y-1.5">
                      <div className="font-mono text-[10px] uppercase text-[#B45309] font-semibold tabular-nums">
                        Missing Required VC Metrics ({selectedRoom.missingMetrics.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedRoom.missingMetrics.map((mm) => (
                          <span
                            key={mm.metricKey}
                            title={mm.whyRequired}
                            className="px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[10.5px] text-[#92400E]"
                          >
                            {mm.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Sauce.vc Mandate Evaluation + Kill Flags */}
                <section data-motion-deal className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#111318]">
                      Sauce.vc Mandate Evaluation
                    </div>
                    {trippedKillFlags.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] font-mono text-[10px] font-semibold tabular-nums text-[#B91C1C]">
                        {trippedKillFlags.length} Kill Flag{trippedKillFlags.length > 1 ? 's' : ''} Tripped
                      </span>
                    )}
                  </div>

                  {trippedKillFlags.length > 0 && (
                    <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 space-y-1.5 text-xs">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#B91C1C]">
                        Sauce Kill Criteria Tripped
                      </div>
                      {trippedKillFlags.map((kf) => (
                        <div key={kf.id} className="text-[11px] text-[#991B1B]">
                          • <strong>{kf.label}</strong> — {kf.detail}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {selectedRoom.mandateEvaluation.map((row) => (
                      <div
                        key={row.gate}
                        className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors duration-[140ms] p-3.5 flex items-start justify-between gap-2.5 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-[#111318]">
                            {row.gate}{' '}
                            {row.mandatory && (
                              <span className="font-mono text-[9px] uppercase px-1 py-0.5 rounded bg-[#F4F2EC] text-[#52525B] mr-1">
                                Mandatory
                              </span>
                            )}
                            <span className="font-mono text-[10.5px] font-normal tabular-nums text-[#71717A]">
                              ({row.mandateRule})
                            </span>
                          </div>
                          <div className="text-[11px] text-[#3F3F46] tabular-nums">{row.observed}</div>
                          <div className="text-[10.5px] text-[#71717A]">{row.note}</div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold uppercase shrink-0 ${
                            row.status === 'pass'
                              ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                              : row.status === 'fail'
                                ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                                : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                          }`}
                        >
                          {row.status === 'pass' && <CheckCircle2 className="h-3 w-3" />}
                          {row.status === 'fail' && <XCircle className="h-3 w-3" />}
                          {row.status === 'unknown' && <HelpCircle className="h-3 w-3" />}
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* VOI Diligence Questions + Editable Partner Pre-Read */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <section data-motion-deal className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#111318]">
                    High-Value Diligence Questions ({selectedRoom.diligenceQuestions.length})
                  </div>
                  <div className="space-y-2.5">
                    {selectedRoom.diligenceQuestions.map((dq, idx) => (
                      <div
                        key={dq.id}
                        className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors duration-[140ms] p-3.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tabular-nums text-[#52525B]">
                            Q{idx + 1} · {dq.category.replace(/_/g, ' ')}
                          </span>
                          <span
                            className={`font-mono text-[9.5px] uppercase px-1.5 py-0.5 rounded ${
                              dq.priority === 'high'
                                ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            {dq.priority}
                          </span>
                        </div>
                        <div className="font-medium text-[#111318] leading-snug">{dq.question}</div>
                        <div className="text-[10.5px] text-[#71717A]">Evidence needed: {dq.evidenceNeeded}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <section data-motion-deal className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#111318]">
                        Editable Partner Pre-Read
                      </div>
                      {isPreReadDirty ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] font-mono text-[9.5px] font-semibold text-[#92400E]">
                          Unsaved edits
                        </span>
                      ) : preReadSavedTick > 0 ? (
                        <span
                          ref={preReadConfirmRef}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] font-mono text-[9.5px] font-semibold tabular-nums text-[#0F766E]"
                        >
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Saved v{selectedRoom.version}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="di-preread-nextstep" className="sr-only">
                        Suggested next step
                      </label>
                      <select
                        id="di-preread-nextstep"
                        value={nextStep}
                        onChange={(e) =>
                          setNextStep(
                            e.target.value as DealRoomRecord['partnerPreRead']['suggestedNextStep']
                          )
                        }
                        className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] font-medium"
                      >
                        <option value="Advance to Partner Meeting">Advance to Partner Meeting</option>
                        <option value="Targeted Diligence First">Targeted Diligence First</option>
                        <option value="Watchlist">Watchlist</option>
                        <option value="Pass">Pass</option>
                      </select>
                    </div>
                  </div>

                  {selectedRoom.partnerPreReadStale && (
                    <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#92400E]">
                      <span>
                        Documents changed since your last manual edit — your Partner Pre-Read was preserved.
                      </span>
                      <button
                        type="button"
                        disabled={refreshingPreRead}
                        onClick={() => void handleRefreshPreRead()}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-[#FDE68A] font-medium text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50 interactive-press"
                      >
                        <RefreshCw className={`h-3 w-3 ${refreshingPreRead ? 'animate-spin' : ''}`} />
                        Refresh Auto-Summary
                      </button>
                    </div>
                  )}

                  {/* Linked Thesis Selector */}
                  <div>
                    <label
                      htmlFor="di-room-thesis"
                      className="block font-mono text-[10px] uppercase text-[#52525B] mb-1"
                    >
                      Linked Investment Thesis
                    </label>
                    <select
                      id="di-room-thesis"
                      value={roomThesisId}
                      onChange={(e) => setRoomThesisId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318]"
                    >
                      <option value="">Standalone (No Linked Thesis)</option>
                      <option value={BENCHMARK_THESIS_ID}>{BENCHMARK_THESIS_TITLE}</option>
                      {orgTheses.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="di-preread-takeaway"
                      className="block font-mono text-[10px] uppercase text-[#52525B] mb-1"
                    >
                      Executive Takeaway
                    </label>
                    <textarea
                      id="di-preread-takeaway"
                      rows={3}
                      value={takeaway}
                      onChange={(e) => setTakeaway(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] leading-relaxed transition-colors focus:outline-none focus:border-[#111318]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="di-preread-strengths"
                        className="block font-mono text-[10px] uppercase tabular-nums text-[#065F46] mb-1"
                      >
                        Strengths ({linesToArray(strengthsText).length}, one per line)
                      </label>
                      <textarea
                        id="di-preread-strengths"
                        rows={4}
                        value={strengthsText}
                        onChange={(e) => setStrengthsText(e.target.value)}
                        placeholder="Add key strengths, one per line..."
                        className="w-full p-2.5 rounded-xl bg-[#ECFDF5]/40 border border-[#A7F3D0] text-xs text-[#111318] leading-relaxed"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="di-preread-concerns"
                        className="block font-mono text-[10px] uppercase tabular-nums text-[#991B1B] mb-1"
                      >
                        Key Concerns ({linesToArray(concernsText).length}, one per line)
                      </label>
                      <textarea
                        id="di-preread-concerns"
                        rows={4}
                        value={concernsText}
                        onChange={(e) => setConcernsText(e.target.value)}
                        placeholder="Add key diligence risks/concerns, one per line..."
                        className="w-full p-2.5 rounded-xl bg-[#FEF2F2]/40 border border-[#FECACA] text-xs text-[#111318] leading-relaxed"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-[#71717A] pt-1">
                    <span>
                      {selectedRoom.partnerPreRead.editedBy
                        ? `Last edited by ${selectedRoom.partnerPreRead.editedBy}`
                        : 'Auto-synthesised from uploaded documents'}
                    </span>
                    <div className="flex items-center gap-2">
                      {!selectedRoom.partnerPreReadStale && selectedRoom.partnerPreRead.editedAt && (
                        <button
                          type="button"
                          disabled={refreshingPreRead}
                          onClick={() => void handleRefreshPreRead()}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#3F3F46] text-xs font-medium disabled:opacity-50 interactive-press"
                        >
                          <RefreshCw className={`h-3 w-3 ${refreshingPreRead ? 'animate-spin' : ''}`} />
                          Reset to Auto
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingPreRead}
                        onClick={() => void handleSavePreRead()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium disabled:opacity-50 interactive-press"
                      >
                        {savingPreRead ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        Save Pre-Read
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
