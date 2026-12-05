'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  Save,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ProposedMandateExtraction } from '@/lib/radar/rubricStudio';
import {
  DEFAULT_SEVEN_CRITERIA,
  type InvestmentRubric,
  type RubricCriterion,
} from '@/lib/radar/v3Types';

export function RubricStudioView() {
  const [rubrics, setRubrics] = useState<InvestmentRubric[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('Fund Investment Mandate Rubric');
  const [description, setDescription] = useState(
    'Editable 7-criterion investment rubric separating mandatory gates, weighted preferences, exclusions, and unknown criteria.'
  );
  const [criteria, setCriteria] = useState<RubricCriterion[]>(() =>
    DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c }))
  );
  const [mandatoryGates, setMandatoryGates] = useState<string[]>([
    'Stage fit within initial fund cheque mandate',
    'No verified legal, regulatory, or safety disqualifiers',
  ]);
  const [exclusions, setExclusions] = useState<string[]>([
    'White-label dropshipping without IP',
    'Paid-acquisition-only models with negative contribution',
  ]);
  const [newGate, setNewGate] = useState('');
  const [newExclusion, setNewExclusion] = useState('');

  // Document extraction state
  const [rawMandateText, setRawMandateText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [proposal, setProposal] = useState<ProposedMandateExtraction | null>(null);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadRubrics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/rubrics', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setRubrics(Array.isArray(data.rubrics) ? data.rubrics : []);
      } else {
        setStatusMsg('Could not load saved rubrics.');
      }
    } catch {
      setStatusMsg('Network error loading saved rubrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRubrics();
  }, [loadRubrics]);

  const weightSum = criteria.reduce((acc, c) => acc + c.weightPct, 0);

  async function handleExtractFromText() {
    if (!rawMandateText.trim()) return;
    setExtracting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/rubrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extract_from_document',
          rawText: rawMandateText.trim(),
          filename: 'pasted-mandate-notes.txt',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Extraction failed');
      setProposal(data.proposal as ProposedMandateExtraction);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Extraction error');
    } finally {
      setExtracting(false);
    }
  }

  async function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/rubrics', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'PDF/text extraction failed');
      setProposal(data.proposal as ProposedMandateExtraction);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Upload extraction error');
    } finally {
      setExtracting(false);
    }
  }

  function applyProposal(p: ProposedMandateExtraction) {
    if (p.proposedMandatoryGates.length > 0) {
      setMandatoryGates(p.proposedMandatoryGates.map((g) => g.label));
    }
    if (p.proposedExclusions.length > 0) {
      setExclusions(p.proposedExclusions.map((ex) => ex.label));
    }
    if (p.proposedWeightHints) {
      setCriteria((prev) =>
        prev.map((c) => ({
          ...c,
          weightPct: p.proposedWeightHints?.[c.key] ?? c.weightPct,
        }))
      );
    }
    setStatusMsg(`Applied proposed criteria from ${p.sourceFilename} — review and click Save Rubric.`);
  }

  async function handleSaveRubric() {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/rubrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          rubric: {
            name: name.trim() || 'Fund Investment Rubric',
            description: description.trim(),
            criteria,
            mandatoryGates: mandatoryGates.map((g, i) => ({
              id: `gate-${i + 1}`,
              label: g,
              ruleType: 'mandatory_gate',
              expression: g,
              rationale: 'Mandate-confirmed hard gate',
            })),
            exclusions: exclusions.map((ex, i) => ({
              id: `excl-${i + 1}`,
              label: ex,
              ruleType: 'exclusion',
              expression: ex,
              rationale: 'Mandate-confirmed anti-thesis exclusion',
            })),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setStatusMsg(`Saved rubric "${data.rubric.name}" (v${data.rubric.version}).`);
      await loadRubrics();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save rubric.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A12]">
            Investment Mandate &amp; Scoring Rubric Studio
          </span>
          <h1 className="font-display text-2xl font-bold text-[#14171A] mt-0.5">
            Editable Criteria, Hard Gates &amp; Mandate Document Extractor
          </h1>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveRubric()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Versioned Rubric
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-[#17694A]/10 border border-[#17694A]/40 text-xs text-[#14171A]">
          {statusMsg}
        </div>
      )}

      {/* Mandate Document Extractor */}
      <section className="espresso-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
              <FileUp className="h-4 w-4 text-[#17694A]" />
              Extract Mandate Criteria From PDF / Markdown / Partner Notes
            </h2>
            <p className="text-xs text-[#626A66]">
              Parses uploaded PDF (`unpdf`) or pasted text to propose mandatory gates, anti-thesis exclusions, and weight shifts for your explicit confirmation.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#14171A] cursor-pointer">
            <FileUp className="h-3.5 w-3.5 text-[#8A5A12]" />
            Upload .PDF / .TXT / .MD
            <input type="file" accept=".pdf,.txt,.md" onChange={(e) => void handleUploadFile(e)} className="hidden" />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <textarea
            rows={3}
            value={rawMandateText}
            onChange={(e) => setRawMandateText(e.target.value)}
            placeholder="Paste fund mandate notes (e.g., Seed ₹5 cr cheques at ₹30–50 cr post, >=55% gross margin required, exclude dropshipping & white-label imports, prioritize repeat consumption and owned IP)..."
            className="lg:col-span-9 px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
          />
          <button
            type="button"
            disabled={extracting || !rawMandateText.trim()}
            onClick={() => void handleExtractFromText()}
            className="lg:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-50"
          >
            {extracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Propose Rubric From Text
          </button>
        </div>

        {proposal && (
          <div className="p-4 rounded-xl bg-[#F6F4EE] border border-[#17694A]/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#17694A] flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Extracted Proposal ({proposal.sourceFilename})
              </div>
              <button
                type="button"
                onClick={() => applyProposal(proposal)}
                className="px-3 py-1.5 rounded-lg bg-[#17694A] text-[#E4EAE7] font-semibold text-xs"
              >
                Confirm &amp; Apply Proposal
              </button>
            </div>
            <p className="text-xs text-[#3F4542]">{proposal.extractionNotes.join(' ')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="font-mono text-[10px] uppercase text-[#8A5A12] mb-1">Proposed Mandatory Gates</div>
                <ul className="list-disc list-inside text-[#14171A] space-y-0.5">
                  {proposal.proposedMandatoryGates.map((g, i) => (
                    <li key={i}>{g.label}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase text-[#B3122A] mb-1">Proposed Exclusions</div>
                <ul className="list-disc list-inside text-[#14171A] space-y-0.5">
                  {proposal.proposedExclusions.map((ex, i) => (
                    <li key={i}>{ex.label}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 7-Criterion Editor */}
      <section className="espresso-card rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#626A66] mb-1">Rubric Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#626A66] mb-1">
              Weight Sum ({weightSum}%)
            </label>
            <div className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-xs text-[#17694A]">
              {weightSum}% total (scoring engine automatically normalizes to 100%)
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {criteria.map((c, idx) => (
            <div key={c.key} className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#14171A] flex items-center gap-2">
                  <Scale className="h-3.5 w-3.5 text-[#D93A0F]" />
                  <span className="font-mono text-[#D93A0F]">{c.key}</span> {c.label}
                </div>
                <div className="text-[11px] text-[#626A66]">{c.description}</div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={5}
                  value={c.weightPct}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setCriteria((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, weightPct: val } : item))
                    );
                  }}
                  className="w-32 accent-[#D93A0F]"
                />
                <span className="w-10 text-right font-mono text-xs font-bold text-[#14171A]">{c.weightPct}%</span>
              </div>
            </div>
          ))}
        </div>

        {/* Gates & Exclusions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#BECEC6]">
          <div className="space-y-2">
            <div className="font-mono text-[10px] uppercase text-[#17694A]">Mandatory Gates</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newGate}
                onChange={(e) => setNewGate(e.target.value)}
                placeholder="Add mandatory gate..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
              />
              <button
                type="button"
                onClick={() => {
                  if (newGate.trim()) {
                    setMandatoryGates((p) => [...p, newGate.trim()]);
                    setNewGate('');
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] text-xs text-[#17694A]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {mandatoryGates.map((g, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] text-xs text-[#14171A]">
                <span>{g}</span>
                <button type="button" onClick={() => setMandatoryGates((p) => p.filter((_, idx) => idx !== i))} className="text-[#626A66] hover:text-[#B3122A]">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="font-mono text-[10px] uppercase text-[#B3122A]">Hard Exclusions</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newExclusion}
                onChange={(e) => setNewExclusion(e.target.value)}
                placeholder="Add anti-thesis exclusion..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
              />
              <button
                type="button"
                onClick={() => {
                  if (newExclusion.trim()) {
                    setExclusions((p) => [...p, newExclusion.trim()]);
                    setNewExclusion('');
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#DFE6E2] text-xs text-[#B3122A]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {exclusions.map((ex, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] text-xs text-[#14171A]">
                <span>{ex}</span>
                <button type="button" onClick={() => setExclusions((p) => p.filter((_, idx) => idx !== i))} className="text-[#626A66] hover:text-[#B3122A]">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Saved Org Rubrics */}
      <section className="espresso-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-[#14171A]">
          Saved Workspace Rubrics ({rubrics.length})
        </h3>
        {loading ? (
          <div className="text-xs text-[#626A66]">Loading rubrics...</div>
        ) : rubrics.length === 0 ? (
          <div className="text-xs text-[#626A66]">
            No custom rubrics saved yet. Adjust criteria above or extract from a mandate PDF and click Save Versioned Rubric.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rubrics.map((r) => (
              <div key={r.id} className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#14171A]">{r.name}</span>
                  <span className="font-mono text-[10px] text-[#17694A]">v{r.version}</span>
                </div>
                <p className="text-[#626A66]">{r.description}</p>
                <div className="font-mono text-[10px] text-[#8A5A12]">
                  {r.criteria.map((c) => `${c.key}:${c.weightPct}%`).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
