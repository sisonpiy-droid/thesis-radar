// POST /api/demand-gaps/ask  { question, vertical?, history? }
// Answers from verified evidence only; abstains when there is none. Needs no login (visitor session + AI quota apply).

import { NextRequest, NextResponse } from 'next/server';
import { callGeminiDirect } from '@/lib/platform/geminiDirect';
import { withPolicy } from '@/lib/platform/routePolicy';
import { buildCorpus, buildPrompt, checkCitations, retrieve, type EvidenceRef } from '@/lib/radar/demand/ask';
import { loadAllSnapshots } from '@/lib/radar/demand/snapshots';

export const runtime = 'nodejs';
export const maxDuration = 60;

let corpus: EvidenceRef[] | null = null;
async function getCorpus() { return (corpus ??= buildCorpus(await loadAllSnapshots())); }

async function handlePOST(req: NextRequest) {
  let b: { question?: unknown; vertical?: unknown; history?: unknown };
  try { b = (await req.json()) as typeof b; } catch { return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 }); }
  const question = typeof b.question === 'string' ? b.question.trim().slice(0, 500) : '';
  if (question.length < 4) return NextResponse.json({ error: 'Ask a question of a few words.' }, { status: 400 });
  const vertical = typeof b.vertical === 'string' && ['consumer-brands', 'consumer-mobile', 'smb-ai'].includes(b.vertical) ? b.vertical : null;
  const history = Array.isArray(b.history)
    ? b.history.slice(-4).map((m) => (m && typeof m === 'object' ? `${(m as { role?: string }).role === 'user' ? 'Student' : 'Buddy'}: ${String((m as { content?: unknown }).content ?? '').slice(0, 400)}` : '')).filter(Boolean).join('\n')
    : '';

  const items = retrieve(await getCorpus(), question, vertical, 8);
  if (!items.length) {
    return NextResponse.json({ answered: false, answer: 'The verified research does not cover this yet, so I will not guess. Try naming a product type, user group or business workflow, or run a fresh research pass on the vertical.', sources: [] });
  }
  const sources = items.map((e, i) => ({ n: i + 1, pocket: e.pocket, stance: e.stance ?? null, summary: e.summary, quote: e.quote, url: e.url, host: e.host, date: e.date, vertical: e.vertical }));
  try {
    const llm = await callGeminiDirect({ tier: 'fast', userPrompt: buildPrompt(question, items, history), temperature: 0.2, maxTokens: 700, timeoutMs: 20000 });
    const text = llm.ok && llm.text ? llm.text.trim() : '';
    const cited = text ? checkCitations(text, items.length) : null;
    if (cited) return NextResponse.json({ answered: true, mode: 'checked-citations', answer: text, cited, sources });
  } catch { /* fall through to the evidence list */ }
  // No model, or its answer cited nothing real: show the evidence itself rather than an unchecked paraphrase.
  return NextResponse.json({ answered: true, mode: 'evidence-only', answer: 'Here is what the verified research says on this. I could not safely summarise it, so read the quotes below.', cited: sources.map((s) => s.n), sources });
}

export const POST = withPolicy('POST /api/demand-gaps/ask', 'ai', handlePOST);
