// POST /api/demand-gaps/plan  { title, statement, vertical, evidence[], serving[] }
// Writes a student-sized plan from the evidence the user is looking at. Advice, clearly labelled as such, not sourced fact.

import { NextRequest, NextResponse } from 'next/server';
import { callGeminiDirect } from '@/lib/platform/geminiDirect';
import { withPolicy } from '@/lib/platform/routePolicy';
import { VERTICALS } from '@/lib/radar/demandGaps';

export const runtime = 'nodejs';
export const maxDuration = 60;
const s = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');

async function handlePOST(req: NextRequest) {
  let b: { title?: unknown; statement?: unknown; vertical?: unknown; evidence?: unknown; serving?: unknown };
  try { b = (await req.json()) as typeof b; } catch { return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 }); }
  const title = s(b.title, 160); if (title.length < 3) return NextResponse.json({ error: 'Missing pocket.' }, { status: 400 });
  const v = VERTICALS.find((x) => x.id === b.vertical);
  const ev = (Array.isArray(b.evidence) ? b.evidence : []).slice(0, 8).map((e, i) => `[${i + 1}] ${s((e as { stance?: unknown })?.stance, 12)}: ${s((e as { summary?: unknown })?.summary, 220)}`);
  const serving = (Array.isArray(b.serving) ? b.serving : []).slice(0, 12).map((x) => s(x, 60)).filter(Boolean);
  const prompt = [
    'You coach a student team in India that wants to build a product for the unmet need below. Write a practical 6-week plan.',
    `Need: ${title}. ${s(b.statement, 300)}`, v ? `Team type: ${v.who}. Typical skills: ${v.build.skills}.` : '',
    `Already serving it: ${serving.join(', ') || 'none found'}.`, 'Evidence the team has seen:', ...ev,
    'Use exactly these headings: Validate first (5 interview questions to ask real users, taken from the evidence), What to build in week 1 to 3 (smallest version), Get the first 10 users (week 4 to 6), What to measure, Risks (use the evidence that argues against, and the products already serving it).',
    'Rules: plain language, at most 280 words, no invented market numbers or company facts beyond what is above, mention evidence numbers like [2] where you rely on them, and say "assumption" for anything you are guessing.',
  ].filter(Boolean).join('\n');
  try {
    const r = await callGeminiDirect({ tier: 'fast', userPrompt: prompt, temperature: 0.4, maxTokens: 900, timeoutMs: 25000 });
    if (r.ok && r.text && r.text.trim().length > 80) return NextResponse.json({ plan: r.text.trim() });
  } catch { /* fall through */ }
  return NextResponse.json({ error: 'Could not write a plan right now. Try again in a moment.' }, { status: 503 });
}

export const POST = withPolicy('POST /api/demand-gaps/plan', 'ai', handlePOST);
