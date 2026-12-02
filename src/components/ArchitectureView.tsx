'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Cpu, Radio, GitBranch, Sparkles, FileSpreadsheet, Activity } from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';

interface ArchNode {
  id: number;
  code: string;
  name: string;
  accent: string;
  role: string;
  inputs: string;
  outputs: string;
  guardrail: string;
  latency: string;
}

const ARCH_NODES: ArchNode[] = [
  {
    id: 1,
    code: 'N1',
    name: 'Thesis Deconstructor',
    accent: '#E07A5F',
    role: 'Normalizes partner fund mandate into weighted positive keyword vectors, stage/geo targets, and hard anti-thesis exclusion patterns.',
    inputs: 'SourcingMandate JSON (Fund, Thesis, Keywords, Exclusions)',
    outputs: 'deconstructedVectors { positiveVectors, antiThesisGuards, targetStage, targetGeo }',
    guardrail: 'Deterministic keyword tokenization prevents prompt drift on exclusion rules.',
    latency: '~3 ms',
  },
  {
    id: 2,
    code: 'N2',
    name: 'Live Signal Harvester',
    accent: '#2EC4B6',
    role: 'Pulls real-time GitHub REST repo stats (stars, forks, language, pushedAt) and fetches public startup landing pages via SSRF-guarded HTTP.',
    inputs: 'websiteUrl, githubRepo (owner/repo)',
    outputs: 'LiveHarvestResult + live telemetry evidence signals',
    guardrail: 'SSRF IP/hostname filter blocks localhost, RFC1918, metadata IPs, and non-HTTP(S) schemes.',
    latency: '180–950 ms (live)',
  },
  {
    id: 3,
    code: 'N3',
    name: 'Founder Pedigree Graph',
    accent: '#D4A373',
    role: 'Scores technical/operator founder alumni graphs (Stripe, Cloudflare, Razorpay, Epic, IIT/Stanford/HUL/Zepto) against domain-specific execution needs.',
    inputs: 'founderSummary, priorCompanies, sector',
    outputs: 'dimensions.founderPedigree (0–100) + [S1..S2] pedigree citations',
    guardrail: 'Rewards verifiable domain execution over vanity press or influencer follower counts.',
    latency: '~4 ms',
  },
  {
    id: 4,
    code: 'N4',
    name: 'Multi-Axis Velocity Scorer',
    accent: '#2EC4B6',
    role: 'Computes 4-axis SignalDimensionScores (Pedigree, Product Velocity, Market Pull, Thesis Fit), 6-month sparkline trajectory, and Timing Window classification.',
    inputs: 'GitHub growth, commits, hiring velocity, traction note, live harvest',
    outputs: 'thesisFitScore, momentumVelocityScore, timingWindow, sparkline6m',
    guardrail: 'Weighted composite requires both Thesis Fit AND Momentum to enter Tier 1 Meet Now.',
    latency: '~5 ms',
  },
  {
    id: 5,
    code: 'N5',
    name: 'Adversarial Skeptic Hype-Filter',
    accent: '#E63946',
    role: 'Red-teams high-noise startups for thin wrapper patterns, waitlist-only vanity hype, zero enterprise retention, or explicit anti-thesis hits—triggering automatic re-ranking.',
    inputs: 'Candidate signals, pitch text, antiThesisGuards, velocity-to-fit ratio',
    outputs: 'hypeTrapFlags[], antiThesisHits[], reRankedBySkeptic, final convictionTier',
    guardrail: 'Hard anti-thesis hit immediately demotes candidate to FILTERED_ANTI_THESIS regardless of buzz.',
    latency: '~6 ms',
  },
  {
    id: 6,
    code: 'N6',
    name: 'Warm-Intro & Note Synthesizer',
    accent: '#E07A5F',
    role: 'Selects highest-probability intro path (Alumni Operator, Angel Co-investor, OSS Community, Direct Partner Note) and drafts a crisp cold note citing [S1..S5].',
    inputs: 'Ranked signals, priorCompanies, founderSummary, mandate.partnerName',
    outputs: 'WarmIntroPlan { bestPathType, mutualBridgeHint, partnerColdNote, buzzwordCheckPassed }',
    guardrail: 'Automated buzzword lint blocks VC clichés ("synergy", "revolutionary", "paradigm shift").',
    latency: '~8 ms / ~1.2s BYOK',
  },
  {
    id: 7,
    code: 'N7',
    name: 'Digest, CRM & OTel Telemetry',
    accent: '#D4A373',
    role: 'Packages printable Weekly Partner Digest HTML, Affinity CRM CSV export, Slack Sourcing Alert markdown, and OpenTelemetry trace spans with latency & cost accounting.',
    inputs: 'RankedStartupDossier[], execution timings, token/cost estimates',
    outputs: 'DiscoveryRunResult { weeklyDigestHtml, affinityCrmCsv, slackAlertMarkdown, spans[] }',
    guardrail: 'Zero-PII session-only BYOK keys; webhook dispatch runs through SSRF validation.',
    latency: '~4 ms',
  },
];

export function ArchitectureView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<number>(5);

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  const selectedNode = ARCH_NODES.find((n) => n.id === selectedNodeId) ?? ARCH_NODES[0];

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#E07A5F]/15 text-[#E07A5F] border border-[#E07A5F]/30">
              <Cpu className="h-3.5 w-3.5" />
              7-Node Hybrid Sourcing Pipeline
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] mt-2.5 tracking-tight">
              ThesisRadar Sourcing &amp; Skeptic Hype-Filter Architecture
            </h2>
            <p className="text-sm text-[#B8ADA0] mt-1.5 leading-relaxed">
              Deterministic signal scoring &amp; SSRF-safe live harvesting form the zero-hallucination
              backbone, paired with an adversarial Skeptic Hype-Filter and optional BYOK LLM
              outreach enrichment. Click any node below to inspect its contract &amp; guardrails.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono shrink-0">
            <div className="px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E]">
              <div className="text-[#857A6D] text-[10px]">ENGINE MODE</div>
              <div className="text-[#2EC4B6] font-semibold mt-0.5">Local + BYOK</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-[#211C17] border border-[#2A241E]">
              <div className="text-[#857A6D] text-[10px]">SECURITY</div>
              <div className="text-[#D4A373] font-semibold mt-0.5">SSRF Guarded</div>
            </div>
          </div>
        </div>
      </div>

      {/* Inline SVG Schematic Diagram */}
      <div data-gsap-card className="espresso-card rounded-2xl p-4 sm:p-6 overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-mono uppercase tracking-wider text-[#B8ADA0]">
            Interactive System Topology — Click a node to inspect
          </span>
          <span className="text-[11px] font-mono text-[#857A6D]">
            OTel Trace Spans Recorded Per Run
          </span>
        </div>

        <svg
          viewBox="0 0 980 390"
          className="w-full h-auto min-w-[740px] select-none"
          role="img"
          aria-label="ThesisRadar 7-node VC sourcing and hype-filter architecture diagram"
        >
          <defs>
            <marker
              id="arrowCopper"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#E07A5F" />
            </marker>
            <marker
              id="arrowTeal"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2EC4B6" />
            </marker>
            <marker
              id="arrowCrimson"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#E63946" />
            </marker>
          </defs>

          {/* Subtle Blueprint Background Grid */}
          <rect x="0" y="0" width="980" height="390" rx="14" fill="#110E0C" stroke="#2A241E" />
          {[140, 280, 420, 560, 700, 840].map((x) => (
            <line key={x} x1={x} y1="16" x2={x} y2="374" stroke="#1C1814" strokeWidth="1" />
          ))}
          {[100, 200, 300].map((y) => (
            <line key={y} x1="16" y1={y} x2="964" y2={y} stroke="#1C1814" strokeWidth="1" />
          ))}

          {/* Top Layer Label */}
          <text
            x="28"
            y="34"
            fill="#857A6D"
            fontSize="10"
            fontFamily="var(--font-jetbrains-mono), monospace"
            letterSpacing="0.1em"
          >
            STAGE A · MANDATE &amp; LIVE SIGNAL INGESTION
          </text>
          <text
            x="28"
            y="222"
            fill="#857A6D"
            fontSize="10"
            fontFamily="var(--font-jetbrains-mono), monospace"
            letterSpacing="0.1em"
          >
            STAGE B · ADVERSARIAL SKEPTIC AUDIT, WARM-INTRO SYNTHESIS &amp; PARTNER ARTIFACTS
          </text>

          {/* Connectors Row 1: N1 -> N2 -> N3 -> N4 */}
          <line x1="215" y1="104" x2="255" y2="104" stroke="#E07A5F" strokeWidth="2" markerEnd="url(#arrowCopper)" />
          <line x1="450" y1="104" x2="490" y2="104" stroke="#2EC4B6" strokeWidth="2" markerEnd="url(#arrowTeal)" />
          <line x1="685" y1="104" x2="725" y2="104" stroke="#2EC4B6" strokeWidth="2" markerEnd="url(#arrowTeal)" />

          {/* Connector N4 -> N5 (Wrap down to Stage B) */}
          <path
            d="M 835 150 L 835 190 L 145 190 L 145 244"
            fill="none"
            stroke="#E63946"
            strokeWidth="2"
            strokeDasharray="6 4"
            markerEnd="url(#arrowCrimson)"
          />
          <rect x="410" y="179" width="166" height="21" rx="6" fill="#171411" stroke="#E63946" strokeOpacity="0.5" />
          <text
            x="493"
            y="193"
            textAnchor="middle"
            fill="#E63946"
            fontSize="9.5"
            fontFamily="var(--font-jetbrains-mono), monospace"
          >
            SKEPTIC RE-RANK PASS
          </text>

          {/* Connectors Row 2: N5 -> N6 -> N7 */}
          <line x1="295" y1="298" x2="355" y2="298" stroke="#E07A5F" strokeWidth="2" markerEnd="url(#arrowCopper)" />
          <line x1="620" y1="298" x2="680" y2="298" stroke="#E07A5F" strokeWidth="2" markerEnd="url(#arrowCopper)" />

          {/* External Live Data Badge above N2 */}
          <rect x="275" y="18" width="155" height="24" rx="12" fill="#2EC4B6" fillOpacity="0.12" stroke="#2EC4B6" strokeOpacity="0.45" />
          <text x="352" y="34" textAnchor="middle" fill="#2EC4B6" fontSize="9.5" fontFamily="var(--font-jetbrains-mono), monospace">
            GitHub API + Web HTML
          </text>
          <line x1="352" y1="42" x2="352" y2="58" stroke="#2EC4B6" strokeWidth="1.5" strokeDasharray="3 2" />

          {/* Nodes Row 1 */}
          {[
            { node: ARCH_NODES[0], x: 25, y: 58, w: 190, h: 92 },
            { node: ARCH_NODES[1], x: 260, y: 58, w: 190, h: 92 },
            { node: ARCH_NODES[2], x: 495, y: 58, w: 190, h: 92 },
            { node: ARCH_NODES[3], x: 730, y: 58, w: 220, h: 92 },
          ].map(({ node, x, y, w, h }) => {
            const active = selectedNodeId === node.id;
            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() => setSelectedNodeId(node.id)}
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="12"
                  fill={active ? '#231D18' : '#171411'}
                  stroke={active ? node.accent : '#2A241E'}
                  strokeWidth={active ? 2 : 1.2}
                />
                <rect x={x + 12} y={y + 12} width="32" height="19" rx="5" fill={node.accent} fillOpacity="0.2" />
                <text
                  x={x + 28}
                  y={y + 25}
                  textAnchor="middle"
                  fill={node.accent}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {node.code}
                </text>
                <text
                  x={x + w - 12}
                  y={y + 25}
                  textAnchor="end"
                  fill="#857A6D"
                  fontSize="9.5"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {node.latency}
                </text>
                <text x={x + 12} y={y + 52} fill="#F5EFE6" fontSize="12.5" fontWeight="600">
                  {node.name}
                </text>
                <text x={x + 12} y={y + 72} fill="#857A6D" fontSize="10">
                  {node.id === 1 && 'Vectors + Anti-Thesis Guards'}
                  {node.id === 2 && 'SSRF-Safe Live Scraper'}
                  {node.id === 3 && 'Operator Alumni Graph'}
                  {node.id === 4 && '4-Axis Fit × Velocity + 6m Trend'}
                </text>
              </g>
            );
          })}

          {/* Nodes Row 2 */}
          {[
            { node: ARCH_NODES[4], x: 25, y: 248, w: 270, h: 102 },
            { node: ARCH_NODES[5], x: 360, y: 248, w: 260, h: 102 },
            { node: ARCH_NODES[6], x: 685, y: 248, w: 265, h: 102 },
          ].map(({ node, x, y, w, h }) => {
            const active = selectedNodeId === node.id;
            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() => setSelectedNodeId(node.id)}
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="12"
                  fill={active ? '#231D18' : '#171411'}
                  stroke={active ? node.accent : '#2A241E'}
                  strokeWidth={active ? 2 : 1.2}
                />
                <rect x={x + 14} y={y + 14} width="32" height="19" rx="5" fill={node.accent} fillOpacity="0.2" />
                <text
                  x={x + 30}
                  y={y + 27}
                  textAnchor="middle"
                  fill={node.accent}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {node.code}
                </text>
                <text
                  x={x + w - 14}
                  y={y + 27}
                  textAnchor="end"
                  fill="#857A6D"
                  fontSize="9.5"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {node.latency}
                </text>
                <text x={x + 14} y={y + 56} fill="#F5EFE6" fontSize="13" fontWeight="600">
                  {node.name}
                </text>
                <text x={x + 14} y={y + 78} fill="#857A6D" fontSize="10.5">
                  {node.id === 5 && 'Wrapper/Hype Detection & Tier Demotion'}
                  {node.id === 6 && 'Cited [S1..S5] Notes · Zero-Buzzword Lint'}
                  {node.id === 7 && 'HTML Digest · Affinity CSV · Slack · OTel'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Inspector */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#2A241E]">
          <div className="flex items-center gap-3">
            <span
              className="px-2.5 py-1 rounded-lg font-mono text-xs font-bold"
              style={{
                backgroundColor: `${selectedNode.accent}22`,
                color: selectedNode.accent,
                border: `1px solid ${selectedNode.accent}55`,
              }}
            >
              {selectedNode.code}
            </span>
            <div>
              <h3 className="font-display text-lg font-bold text-[#F5EFE6]">{selectedNode.name}</h3>
              <p className="text-xs text-[#857A6D]">Selected Pipeline Stage Specification</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#211C17] border border-[#2A241E] font-mono text-xs text-[#B8ADA0]">
            Typical Latency: {selectedNode.latency}
          </span>
        </div>

        <p className="text-sm text-[#F5EFE6]/90 mt-4 leading-relaxed">{selectedNode.role}</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
          <div className="p-3.5 rounded-xl bg-[#211C17] border border-[#2A241E]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
              Inputs
            </div>
            <div className="text-xs text-[#F5EFE6] font-mono mt-1.5 leading-relaxed">
              {selectedNode.inputs}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#211C17] border border-[#2A241E]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
              Typed Outputs
            </div>
            <div className="text-xs text-[#2EC4B6] font-mono mt-1.5 leading-relaxed">
              {selectedNode.outputs}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#211C17] border border-[#2A241E]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
              Production Guardrail
            </div>
            <div className="text-xs text-[#D4A373] mt-1.5 leading-relaxed">
              {selectedNode.guardrail}
            </div>
          </div>
        </div>
      </div>

      {/* Architectural Guarantees Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            icon: Radio,
            title: 'Real External Harvesting',
            desc: 'Live GitHub REST API telemetry and real HTTP HTML title/meta extraction with strict SSRF IP/DNS safety.',
            color: '#2EC4B6',
          },
          {
            icon: ShieldCheck,
            title: 'Skeptic Re-Ranking Loop',
            desc: 'Prevents high-hype generic wrappers or token launches from polluting Partner Mondays even when social velocity spikes.',
            color: '#E63946',
          },
          {
            icon: GitBranch,
            title: 'Citation-Grounded Outreach',
            desc: 'Every partner cold note maps explicitly to [S1..S5] evidence tags and passes automated cliché/buzzword rejection.',
            color: '#E07A5F',
          },
          {
            icon: Sparkles,
            title: 'Local Engine + Session BYOK',
            desc: 'Works instantly with $0 deterministic Local Signal Engine, or upgrades narrative notes via session-only Gemini, OpenAI, or Anthropic.',
            color: '#D4A373',
          },
          {
            icon: FileSpreadsheet,
            title: 'Instant Partner Artifacts',
            desc: 'Generates printable HTML Weekly Partner Digest, Affinity CRM CSV export, and Slack webhook alerts from a single scan.',
            color: '#E07A5F',
          },
          {
            icon: Activity,
            title: 'OpenTelemetry Traceability',
            desc: 'Records span offsets, execution duration, token estimates, cost USD, and payload previews across all 7 sourcing stages.',
            color: '#2EC4B6',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} data-gsap-card className="espresso-card rounded-2xl p-4">
              <div
                className="h-9 w-9 rounded-xl flex items-center justify-center mb-3"
                style={{ backgroundColor: `${item.color}1C`, color: item.color }}
              >
                <Icon className="h-[18px] w-[18px]" />
              </div>
              <h4 className="font-display text-sm font-semibold text-[#F5EFE6]">{item.title}</h4>
              <p className="text-xs text-[#B8ADA0] mt-1 leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
