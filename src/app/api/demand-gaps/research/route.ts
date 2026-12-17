// POST /api/demand-gaps/research  { topic, vertical?, geography? }
// Runs the full research on a topic the user typed: plan, search, verified extraction, scoring, then a supply scan per pocket.
// Nothing is stored server-side; the browser keeps the result. Takes about a minute and spends search credits, so it is AI-quota limited.

import { NextRequest, NextResponse } from 'next/server';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { runSectorBrief } from '@/lib/radar/sectorBrief';
import { scanSupply } from '@/lib/radar/demand/supply';
import { withPolicy } from '@/lib/platform/routePolicy';

export const runtime = 'nodejs';
export const maxDuration = 300;

const VERTICALS = ['consumer-brands', 'consumer-mobile', 'smb-ai', 'custom'];
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  let b: { topic?: unknown; vertical?: unknown; geography?: unknown };
  try { b = (await req.json()) as typeof b; } catch { return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 }); }
  const topic = clean(b.topic, 120);
  if (topic.length < 3) return NextResponse.json({ error: 'Type a topic of a few words, like "dating apps" or "tools for tutors".' }, { status: 400 });
  const geography = clean(b.geography, 40) || 'India';
  const vertical = typeof b.vertical === 'string' && VERTICALS.includes(b.vertical) ? b.vertical : 'custom';
  const brief = `Research "${topic}" in ${geography}. Work out the market it sits in, what users complain about or wish existed, who the main alternatives are (a named company is an incumbent to study, not the topic), and where demand is unmet. A pocket is a specific need that many people state or act on, where existing products are few, weak, overpriced or poorly rated. Test each pocket for and against, and name the companies or products already serving it.`;
  try {
    const sectorBrief = await runSectorBrief({ industry: topic, geography, brief });
    const pockets = sectorBrief.hypotheses.filter((h) => h.evidence.length > 0).map((h) => ({ id: h.id, title: h.title, statement: h.statement }));
    if (!pockets.length) return NextResponse.json({ error: 'The research found no usable evidence for this topic. Try a broader topic or different wording.', code: 'RESEARCH_NO_EVIDENCE' }, { status: 422 });
    // The supply scan is an add-on: if it fails, keep the research (it cost credits) and say supply is incomplete.
    let supply = {}; let warning = '';
    try { supply = await scanSupply(pockets, topic); } catch { warning = 'The search for existing products did not finish, so "already serving" counts may be too low. Check competitors yourself.'; }
    return NextResponse.json({ ok: true, topic, vertical, geography, createdAt: new Date().toISOString(), brief: sectorBrief, supply, warning }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Research failed.';
    const code = /^(RESEARCH_[A-Z_]+):/.exec(message)?.[1] ?? 'RESEARCH_FAILED';
    const friendly = code === 'RESEARCH_SOURCES_TOO_FEW' ? 'The search returned too little to analyse. Try a broader topic. If it keeps happening, the search quota may be used up.'
      : code === 'RESEARCH_NOT_CONFIGURED' ? 'Live research is not set up on this server yet.' : message.replace(/^RESEARCH_[A-Z_]+:\s*/, '') || 'The research failed. Please try again.';
    return NextResponse.json({ error: friendly, code }, { status: code === 'RESEARCH_NOT_CONFIGURED' ? 503 : 502 });
  }
}

export const POST = withPolicy('POST /api/demand-gaps/research', 'ai', handlePOST);
