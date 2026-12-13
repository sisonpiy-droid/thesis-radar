'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Bot, Loader2, Send, Sparkles, User } from 'lucide-react';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import { card, h2, muted } from './SauceTools';
import { SauceAnswerSearch, type AnswerCard } from './SauceAnswerSearch';
import { TOYS_ANSWERS, TOPICS } from '@/lib/radar/sauce/toysAnswers';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  citations?: string[];
  sourceMode?: string;
}

const TOYS_STARTER_PROMPTS = [
  "Why didn't we select Smartivity?",
  "Why is Panda's Box a contrast case instead of a lead?",
  'Why did wooden toy brands like Shumee fail to scale?',
  'Compare Kalakaram vs FundooLabs — which one first?',
  'Explain the 10–20× vs 4.79× return bridge.',
  'Should Sauce invest in an AI talking plush brand? (Outside thesis)',
];

function summarizeDocForCopilot(doc: ThesisDocument | null | undefined): string {
  if (!doc) return '';
  const topCompanies = [...(doc.companies ?? [])]
    .sort((a, b) => b.centreScore - a.centreScore)
    .slice(0, 8)
    .map((c) => `${c.companyName} (score ${Math.round(c.centreScore)}, ${c.stage}, ${c.funnelStatus})`)
    .join('; ');
  const metrics = (doc.executiveSummary?.headlineMetricSummary ?? [])
    .slice(0, 6)
    .map((m) => `${m.label}: ${m.value}`)
    .join(' | ');
  const recs = (doc.executiveSummary?.recommendations ?? []).slice(0, 4).join(' ; ');
  const falsify = (doc.centralThesis?.falsificationConditions ?? []).slice(0, 4).join(' ; ');
  return [
    `Title: ${doc.title}`,
    `Verdict: ${doc.executiveSummary?.revisedAnswer || ''}`,
    `Conviction: ${doc.executiveSummary?.convictionLevel || ''}`,
    metrics ? `Key Metrics: ${metrics}` : '',
    topCompanies ? `Top Screened Companies: ${topCompanies}` : '',
    recs ? `Recommendations: ${recs}` : '',
    falsify ? `Falsification / Risks: ${falsify}` : '',
    doc.ventureReturns ? `Returns: Expected MOIC ${doc.ventureReturns.expectedMoic.toFixed(2)}x at Rs ${doc.ventureReturns.input.entryPostMoney} cr entry` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

interface CopilotProps {
  industry?: string;
  doc?: ThesisDocument | null;
  /** Indexed answers; defaults to the toys thesis index for toys. */
  entries?: AnswerCard[];
  topics?: string[];
  starters?: string[];
  blurb?: string;
  openId?: string | null;
  onOpenPage?: (page: number, mode: '22p' | '13s') => void;
  onJump?: (tab: string) => void;
}

export function SauceToysCopilot({ industry = "Kids' play and toys", doc = null, entries, topics, starters: startersProp, blurb, openId, onOpenPage, onJump }: CopilotProps) {
  const isToys = /toy/i.test(industry);
  const indexed = entries ?? (isToys ? TOYS_ANSWERS : []);
  const indexTopics = topics ?? (isToys ? TOPICS : []);
  const sectorContext = useMemo(() => (isToys ? '' : summarizeDocForCopilot(doc)), [isToys, doc]);
  const starters = useMemo(
    () =>
      startersProp ? startersProp : isToys
        ? TOYS_STARTER_PROMPTS
        : [
            `What is the winning Sauce.vc play in ${industry}?`,
            `Why would an incumbent or reseller fail Sauce's filter in ${industry}?`,
            `What are the top 3 pre-cheque diligence risks in ${industry}?`,
            `How does a ₹1,000 Cr brand return 10–20× in ${industry}?`,
          ],
    [isToys, industry, startersProp]
  );

  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      content: isToys
        ? "Ask me anything about our **22-page India Physical Toys thesis** — or test **any brand or question outside the thesis** (e.g., why we didn't select a specific brand, how a new startup scores against Sauce's Seed mandate, or exact page-cited numbers)."
        : `Ask me anything about **${industry}** through Sauce VC's Seed mandate — grounded in the generated sector report${doc ? ` (${doc.companies.length} companies screened)` : ''}, plus live reasoning for brands outside the report.`,
      citations: isToys ? ['22p Thesis p.01–22', 'Live Mandate Reasoning'] : [`${industry} Report`, 'Sauce Seed Mandate'],
      sourceMode: 'ready',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  async function ask(q: string) {
    const clean = q.trim();
    if (!clean || loading) return;
    const nextHistory = [...messages, { role: 'user' as const, content: clean }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    try {
      const res = await fetch('/api/sauce/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: clean,
          industry,
          sectorContext,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.answer || data.error || 'Could not generate an answer right now.',
          citations: Array.isArray(data.citations) ? data.citations : undefined,
          sourceMode: data.sourceMode,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Network hiccup reaching the research endpoint — please retry your question.',
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }

  return (
    <div className="space-y-4">
      {indexed.length > 0 && (
        <SauceAnswerSearch
          entries={indexed}
          topics={indexTopics}
          title="Search the thesis: answer, math, research and where to find it"
          blurb={blurb ?? 'Type the question you were just asked. You get the answer, the calculation behind it, the research it rests on, why we took that view, and the exact page or slide to open.'}
          starters={isToys ? ['Why didn’t we pick Smartivity?', 'How do you get 10–20× returns?', 'Why is Kalakaram #1?', 'How big is the market?'] : (startersProp ?? []).slice(0, 4)}
          openId={openId}
          onOpenPage={onOpenPage}
          onJump={onJump}
          onAskLive={(q) => void ask(q)}
        />
      )}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#5F1138]">
              <Sparkles className="h-3.5 w-3.5" />
              IC Q&amp;A Copilot · 22-Page Thesis + Live Mandate Reasoning
            </div>
            <h2 className={`${h2} mt-1`}>Not in the index? Ask the live assistant</h2>
            <p className={`${muted} mt-1`}>
              Grounded in all 22 pages, 64 screened brands, 74,009 ratings, and n=38 parent survey — plus live reasoning for brands outside the thesis.
            </p>
          </div>
        </div>

        {/* 1-Click Starter Chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          {starters.map((p) => (
            <button
              key={p}
              type="button"
              disabled={loading}
              onClick={() => void ask(p)}
              className="rounded-full border border-[#D8D3C8] bg-[#F8F5EF] px-3 py-1.5 text-xs text-[#233E39] font-medium hover:bg-[#233E39] hover:text-white hover:border-[#233E39] transition disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>
      </section>

      {/* Conversation Feed */}
      <section className="rounded-2xl border border-[#E5E2DC] bg-white overflow-hidden">
        <div className="h-[460px] overflow-y-auto p-5 space-y-4 bg-[#FAF8F4]">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="h-8 w-8 rounded-lg bg-[#233E39] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#5F1138] text-white'
                    : 'bg-white border border-[#E5E2DC] text-[#14171A] shadow-[0_2px_10px_-6px_rgba(0,0,0,0.08)]'
                }`}
              >
                <div>{m.content}</div>
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-[#EFECE6] flex flex-wrap items-center gap-1.5">
                    {m.citations.map((c) => (
                      <span
                        key={c}
                        className="rounded bg-[#233E39]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#233E39]"
                      >
                        {c}
                      </span>
                    ))}
                    {m.sourceMode === 'live-llm' && (
                      <span className="font-mono text-[10px] text-[#5F1138] ml-auto">Live AI Synthesis</span>
                    )}
                  </div>
                )}
              </div>
              {m.role === 'user' && (
                <div className="h-8 w-8 rounded-lg bg-[#5F1138]/15 text-[#5F1138] flex items-center justify-center shrink-0 mt-0.5">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#646C7A] pl-11">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5F1138]" />
              Searching 22-page thesis &amp; applying Sauce mandate reasoning...
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
          className="flex items-center gap-2 border-t border-[#E5E2DC] bg-white p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything — e.g. 'Why didn't we select Funskool or LEGO?' or 'What is Kalakaram's biggest risk?'"
            className="flex-1 rounded-xl border border-[#D8D3C8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#14171A] placeholder:text-[#71717A] focus:outline-none focus:border-[#233E39]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#233E39] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#192E2A] disabled:opacity-40 transition"
          >
            <Send className="h-3.5 w-3.5" /> Ask
          </button>
        </form>
      </section>
    </div>
  );
}
