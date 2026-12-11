'use client';

// Charts and calculators for the Sauce x Toys investment thesis (Dec 2026).
// Unified FX: US$1 = Rs 92.55 (RBI/FBIL). Interactive calculators are marked as deterministic models.
import React, { useMemo, useState } from 'react';
import { ltvToCac, returnsModel } from '@/lib/radar/sauce/lens';
import { card, h2, muted, Num, Slider, Stat } from './SauceTools';
import type { ThesisDocument } from '@/lib/radar/v3Types';

const th = 'py-1.5 pr-3 text-left font-semibold text-[#3F4542]';
const td = 'py-1.5 pr-3 text-[#14171A]';
const f0 = (n: number) => Math.round(n).toLocaleString('en-IN');

export function Bar({ label, value, max, text, tone = '#2B0D2C' }: { label: string; value: number; max: number; text?: string; tone?: string }) {
  return (
    <div className="text-xs group">
      <div className="flex justify-between gap-2">
        <span className="text-[#111318] font-medium">{label}</span>
        <span className="font-mono tabular-nums text-[#3F3F46]">{text ?? f0(value)}</span>
      </div>
      <div className="h-2 rounded-full bg-[#ECEAE3] mt-1.5 overflow-hidden">
        <div
          className="h-2 rounded-full transition-all duration-300"
          style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: tone }}
        />
      </div>
    </div>
  );
}

/* 1. Priority index for the final 3+2 shortlist + benchmark contrast. */
const V1 = [
  { name: 'Kalakaram (Lead #1 · PLAY 15/20)', fit: 95, ev: 11, moat: 10, time: 5, printed: 92.0 },
  { name: 'FundooLabs (Lead #2 · PLAY 14/20)', fit: 92, ev: 10, moat: 10, time: 5, printed: 88.0 },
  { name: 'STEMPlay Labs (Unfunded #3 · 13*)', fit: 90, ev: 7, moat: 10, time: 4, printed: 79.0 },
  { name: 'CocoMoco Kids (Unfunded #4 · 12*)', fit: 86, ev: 8, moat: 8, time: 4, printed: 75.5 },
  { name: 'Gubbachhi (Bench #1 · PLAY 13/20)', fit: 84, ev: 8, moat: 8, time: 4, printed: 74.5 },
  { name: "Panda's Box (Contrast · 12–15% rep.)", fit: 74, ev: 9, moat: 6, time: 4, printed: 71.0 },
];
export function PriorityLab() {
  const [w, setW] = useState({ fit: 30, ev: 30, moat: 20, time: 20 });
  const rows = useMemo(() => {
    const t = w.fit + w.ev + w.moat + w.time || 1;
    return V1.map((c) => ({ ...c, score: ((c.fit / 100) * w.fit + (c.ev / 12) * w.ev + (c.moat / 12) * w.moat + (c.time / 5) * w.time) / t * 100 })).sort((a, b) => b.score - a.score);
  }, [w]);
  const set = (k: keyof typeof w) => (v: number) => setW({ ...w, [k]: v });
  return (
    <section className={card}>
      <h2 className={h2}>Shortlist priority sensitivity: change weights, watch order move</h2>
      <p className={`${muted} mt-1`}>Mandate fit (/100), verified evidence (/12), IP &amp; depletion moat (/12), and Seed timing (/5). At base weights (30/30/20/20), Slightly Funded leads Kalakaram and FundooLabs rank #1 and #2 ahead of our unfunded bets and contrast case.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Fit with Sauce" value={w.fit} onChange={set('fit')} min={0} max={100} step={5} />
        <Slider label="Evidence" value={w.ev} onChange={set('ev')} min={0} max={100} step={5} />
        <Slider label="Moat" value={w.moat} onChange={set('moat')} min={0} max={100} step={5} />
        <Slider label="Timing" value={w.time} onChange={set('time')} min={0} max={100} step={5} />
      </div>
      <div className="mt-4 space-y-2">{rows.map((r, i) => <Bar key={r.name} label={`${i + 1}. ${r.name}`} value={r.score} max={100} text={r.score.toFixed(1)} tone={i === 0 ? '#D93A0F' : '#14171A'} />)}</div>
      <button className="mt-3 border border-[#14171A] px-2.5 py-1 text-xs font-semibold" onClick={() => setW({ fit: 30, ev: 30, moat: 20, time: 20 })}>Reset to base weights</button>
    </section>
  );
}

/* 2. Income, spend per child and the market that follows. */
export function SpendModel() {
  const [spendRs, setSpendRs] = useState(635); // US$6.86 at unified RBI/FBIL FX Rs 92.55/$
  const [kids, setKids] = useState(30);        // ~30 crore children ages 0-12
  const [target, setTarget] = useState(1000);
  const [retail, setRetail] = useState(false);
  const market = spendRs * kids;               // Rs crore (spend in Rs x crore children)
  const base = 18900, years = 8;
  const cagr = (Math.pow(market / base, 1 / years) - 1) * 100;
  const rev = retail ? target * 2 : target;
  const share = (rev / market) * 100;
  const usd = spendRs / 92.55;
  return (
    <section className={card}>
      <h2 className={h2}>Income, spend per child and headroom</h2>
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#14171A]">Income per head (US$)</h3>
          <Bar label="2009" value={1000} max={4000} text="1,000" /><Bar label="2019" value={2000} max={4000} text="2,000" /><Bar label="2030 (SBI Research)" value={4000} max={4000} text="4,000, the inflection" tone="#17694A" />
          <h3 className="text-sm font-semibold text-[#14171A] pt-3">Yearly toy spend per child (US$)</h3>
          <Bar label="India today (Rs 635)" value={6.86} max={35} text="$6.86" /><Bar label="China at $4,000 GDP/cap" value={35} max={35} text="under $35" tone="#17694A" />
          <p className={muted}>Unified FX: US$1 = Rs 92.55. Bottom-up Urban India-1 net learning SAM sits at Rs 1,363 cr today and triples to Rs 5,074 cr by 2034 (within -0.21% of top-down vendor math).</p>
        </div>
        <div className="space-y-3">
          <Slider label={`Spend per child per year: Rs ${f0(spendRs)} ($${usd.toFixed(1)})`} value={spendRs} onChange={setSpendRs} min={300} max={3500} step={15} />
          <Slider label={`Children (crore): ${kids}`} value={kids} onChange={setKids} min={20} max={40} />
          <Num label="Brand revenue target (cr)" value={target} onChange={setTarget} step={100} min={100} />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="h-4 w-4 accent-[#17694A]" checked={retail} onChange={(e) => setRetail(e.target.checked)} />Adjust to retail (a brand keeps about half the retail price)</label>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Market, cr" value={f0(market)} />
            <Stat label="Growth needed to 2034" value={`${cagr.toFixed(1)}%`} sub={`from 18,900 cr, ${years}y`} />
            <Stat label="Share needed" value={`${share.toFixed(1)}%`} />
          </div>
          <p className={muted}>Deterministic model. At Rs 635 and 30 crore children, the market is ~Rs 19,050 cr (matching our Rs 18,900 cr base). At 9.53% CAGR to 2034 (Rs 39,150 cr), a Rs 1,000 cr brand needs 2.55% total share (5.11% retail / 19.7% reachable learning SAM).</p>
        </div>
      </div>
    </section>
  );
}

/* 3. The path to 1,000 cr from a company's own revenue today. */
const STARTS = [
  { name: 'Kalakaram (FY25 profitable lead)', cr: 5.0 },
  { name: "Panda's Box (FY25 contrast)", cr: 8.77 },
  { name: 'Clapstore Toys (FY25 bench)', cr: 4.4 },
  { name: 'Smartivity (FY25 benchmark, incl. exports)', cr: 52.7 },
  { name: 'Custom', cr: 10 },
];
export function PathTo1000({ starts = STARTS }: { starts?: Array<{ name: string; cr: number }> }) {
  const [i, setI] = useState(0);
  const [custom, setCustom] = useState(30);
  const [yrs, setYrs] = useState(8);
  const [goal, setGoal] = useState(1000);
  const [hoverYr, setHoverYr] = useState<number | null>(null);
  const start = starts[i].name === 'Custom' ? custom : starts[i].cr;
  const cagr = (Math.pow(goal / Math.max(start, 0.1), 1 / yrs) - 1) * 100;
  const pts = Array.from({ length: yrs + 1 }, (_, y) => start * Math.pow(1 + cagr / 100, y));
  const W = 560, H = 180, padL = 36, padR = 18, padT = 18, padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const mx = Math.max(...pts, 1);
  const coords = pts.map((v, y) => ({
    y,
    val: v,
    cx: padL + (y / yrs) * plotW,
    cy: padT + plotH - (v / mx) * plotH,
  }));
  const line = coords.map((c) => `${c.cx},${c.cy}`).join(' ');
  const area = `${padL},${padT + plotH} ${line} ${padL + plotW},${padT + plotH}`;
  const activePt = hoverYr !== null ? coords[hoverYr] : null;

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={h2}>The path to the revenue bar</h2>
        {activePt && (
          <span className="font-mono text-[11px] px-2.5 py-1 rounded-md bg-[#2B0D2C] text-white tabular-nums">
            Year {activePt.y}: Rs {f0(activePt.val)} cr
          </span>
        )}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-4">
        <label className="text-xs text-[#52525B] md:col-span-2">Start from
          <select className="mt-1 w-full rounded-lg border border-[#E2DFD7] bg-white px-2.5 py-2 text-xs text-[#111318] focus:outline-none focus:border-[#2B0D2C]" value={i} onChange={(e) => setI(+e.target.value)}>{starts.map((s, k) => <option key={s.name} value={k}>{s.name}</option>)}</select></label>
        {starts[i].name === 'Custom' && <Num label="Revenue today (cr)" value={custom} onChange={setCustom} min={1} />}
        <Num label="Goal (cr)" value={goal} onChange={setGoal} step={100} min={100} />
        <Slider label={`Years: ${yrs}`} value={yrs} onChange={setYrs} min={3} max={10} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2.5"><Stat label="Growth needed a year" value={`${cagr.toFixed(0)}%`} /><Stat label="Revenue in last year" value={`${f0(pts[yrs])} cr`} /><Stat label="Start" value={`${start} cr`} /></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full overflow-visible" role="img" aria-label="Revenue trajectory path">
        {[0, 0.5, 1].map((t) => {
          const gy = padT + plotH - t * plotH;
          return (
            <g key={t}>
              <line x1={padL} y1={gy} x2={W - padR} y2={gy} stroke="#ECEAE3" strokeWidth="1" />
              <text x={padL - 6} y={gy + 3} textAnchor="end" fontSize="9" fill="#71717A" fontFamily="monospace">
                {f0(mx * t)}
              </text>
            </g>
          );
        })}
        <polygon points={area} fill="#D93A0F" fillOpacity="0.07" />
        <polyline points={line} fill="none" stroke="#D93A0F" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        {coords.map((c) => (
          <g
            key={c.y}
            onMouseEnter={() => setHoverYr(c.y)}
            onMouseLeave={() => setHoverYr(null)}
            className="cursor-pointer"
          >
            <circle cx={c.cx} cy={c.cy} r={hoverYr === c.y ? 5.5 : 3.5} fill={hoverYr === c.y ? '#D93A0F' : '#2B0D2C'} stroke="#FFFFFF" strokeWidth="1.5" />
            <text x={c.cx} y={H - 6} textAnchor="middle" fontSize="9" fill="#71717A" fontFamily="monospace">
              Y{c.y}
            </text>
            <title>{`Year ${c.y}: Rs ${f0(c.val)} cr`}</title>
          </g>
        ))}
      </svg>
      <p className={`${muted} mt-2`}>From Kalakaram (Rs 5 cr FY25), reaching Rs 500–1,000 cr in 7–8 years requires compounding through 3–4 learning formats across ages 2–12. Sauce benchmarks Hocco (on track for Rs 800–1,000 cr net sales in Y3) and Innovist (Rs 500 cr profitable).</p>
    </section>
  );
}

/* 4. Why repeat decides the economics. */
export function RepeatLab({ generic = false }: { generic?: boolean }) {
  const [aov, setAov] = useState(816);
  const [gm, setGm] = useState(70);
  const [ful, setFul] = useState(25);
  const [cac, setCac] = useState(440);
  const contrib = gm - ful;
  const data = [1, 2, 3, 4, 5].map((o) => ({ o, x: ltvToCac(aov, contrib, o, cac) }));
  const breakeven = cac / ((aov * contrib) / 100);
  const need3 = (3 * cac) / ((aov * contrib) / 100);
  return (
    <section className={card}>
      <h2 className={h2}>Repeat is the lever: LTV to CAC by orders per customer</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Num label="Order value (Rs)" value={aov} onChange={setAov} step={50} min={100} /><Num label="Gross margin %" value={gm} onChange={setGm} min={0} max={90} />
        <Num label="Fulfilment and returns %" value={ful} onChange={setFul} min={0} max={50} /><Num label="Acquisition cost (Rs)" value={cac} onChange={setCac} step={25} min={50} />
      </div>
      <div className="mt-4 space-y-2">{data.map((d) => <Bar key={d.o} label={`${d.o} order${d.o > 1 ? 's' : ''}`} value={d.x} max={Math.max(4, ...data.map((q) => q.x))} text={`${d.x.toFixed(2)}x`} tone={d.x >= 2.5 ? '#17694A' : d.x >= 1 ? '#14171A' : '#B3261E'} />)}</div>
      <p className={`${muted} mt-3`}>Contribution {contrib}% of Rs {aov} = Rs {f0((aov * contrib) / 100)} an order. Break-even at {breakeven.toFixed(1)} orders; a 3x return needs {need3.toFixed(1)}. {generic
        ? "Enter this sector's real order value, margin and CAC; the defaults are illustrative, not data."
        : 'At verified 5%-GST D2C craft inputs (Rs 816 net AOV, 45% CM2 = +Rs 368/order, Rs 440 CAC), 1 order gives 0.84x LTV:CAC (underwater) while 3 consumable orders lift LTV:CAC to 2.52x. Hard 100-day pass bar: >=1.5x 90d same-brand repeat.'}</p>
    </section>
  );
}

/* 5. Return multiples by exit revenue and multiple. */
export function ReturnGrid({ generic = false }: { generic?: boolean }) {
  const [post, setPost] = useState(60);
  const [dil, setDil] = useState(40);
  const revs = [300, 500, 700, 1000, 1500], mults = [1.5, 2.0];
  const cell = (r: number, m: number) => returnsModel({ chequeCr: 5, postMoneyCr: post, dilutionPct: dil, exitRevenueCr: r, exitMultiple: m }).moic;
  return (
    <section className={card}>
      <h2 className={h2}>Return on a Rs 5 cr cheque by exit revenue</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><Slider label={`Entry post-money: Rs ${post} cr`} value={post} onChange={setPost} min={20} max={120} step={5} /><Slider label={`Dilution before exit: ${dil}%`} value={dil} onChange={setDil} min={0} max={70} step={5} /></div>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[26rem]"><thead><tr><th className={th}>Exit revenue</th>{mults.map((m) => <th key={m} className={th}>Sold at {m}x sales</th>)}</tr></thead>
        <tbody className="divide-y divide-[#B8C2BD]">{revs.map((r) => <tr key={r}><td className={`${td} font-semibold`}>{f0(r)} cr</td>{mults.map((m) => { const v = cell(r, m); return <td key={m} className={td}><div className="flex items-center gap-2"><span className="font-mono w-14">{v.toFixed(1)}x</span><div className="h-2 bg-[#E4EAE7] flex-1"><div className="h-2 bg-[#14171A]" style={{ width: `${Math.min(100, v * 2.5)}%` }} /></div></div></td>; })}</tr>)}</tbody></table></div>
      <p className={`${muted} mt-2`}>{generic
        ? 'Whole stake sold at exit, no preference waterfall. The Investment Call tab shows the probability-weighted view.'
        : 'At Rs 60 cr post and 40% dilution (KiwiCo <=Rs 100 cr equity cap + 1.45% TReDS festive debt): a Rs 1,000 cr breakout at 1.5–2.0x returns 15.0–20.0x (17.5x base). Probability-weighted expected MOIC is 4.79x (drops to 2.40x at Rs 120 cr entry).'}</p>
    </section>
  );
}

/* 6. Where the best Indian brands earn their revenue. */
export function ExportSplit() {
  const rows = [
    { name: 'Skillmatics (Consolidated FY26)', india: 13, note: 'FY26 Rs 659 cr consolidated (~87% abroad, Rs 169 cr ads); Indian entity FY25 Rs 103 cr (+39%)' },
    { name: 'PlayShifu', india: 25, note: 'About 75% abroad (Inc42)' },
    { name: 'Smartivity (Audited FY25)', india: 60, note: 'FY25 Rs 52.7 cr (+46%, +Rs 4.2 cr PAT, 33.1% ROCE); ~Rs 31.6 cr India / ~40% exports' },
  ];
  return (
    <section className={card}>
      <h2 className={h2}>India versus abroad: where the revenue is earned</h2>
      <div className="mt-3 space-y-3">{rows.map((r) => (
        <div key={r.name} className="text-xs"><div className="flex justify-between"><span>{r.name}</span><span className="font-mono">India {r.india}% | abroad {100 - r.india}%</span></div>
          <div className="flex h-2.5 mt-1"><div className="bg-[#17694A]" style={{ width: `${r.india}%` }} /><div className="bg-[#14171A]" style={{ width: `${100 - r.india}%` }} /></div><div className="text-[#3F4542] mt-0.5">{r.note}</div></div>))}</div>
      <h3 className="mt-4 text-sm font-semibold text-[#14171A]">Skillmatics US acquisition cost (company claim)</h3>
      <div className="mt-2 space-y-2"><Bar label="2021" value={6.8} max={7} text="$6.80" /><Bar label="2025" value={4.3} max={7} text="$4.30" tone="#17694A" /></div>
      <p className={`${muted} mt-2`}>Where the split is known, India revenue is only 27-86 cr, so no Indian learning brand has yet built 100 cr at home. Smartivity's founder says Amazon's US toys category is 50x India's, and its US-bound prices rose 13-15% after tariffs. This is why the India-first gate matters.</p>
    </section>
  );
}

/* 7. BIS cost estimator. */
export function BisEstimator() {
  const [cats, setCats] = useState(3);
  const [ownLab, setOwnLab] = useState(false);
  const lo = 1000 + cats * 30000 + (ownLab ? 500000 : 0), hi = 5000 + cats * 70000 + (ownLab ? 1500000 : 0);
  return (
    <section className={card}>
      <h2 className={h2}>BIS certification: a one-time cost, not a moat</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><Slider label={`Product categories to certify: ${cats}`} value={cats} onChange={setCats} min={1} max={12} />
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="h-4 w-4 accent-[#17694A]" checked={ownLab} onChange={(e) => setOwnLab(e.target.checked)} />Add a maker&apos;s own lab (Rs 5-15 lakh)</label></div>
      <div className="mt-3 grid grid-cols-2 gap-2"><Stat label="Low estimate" value={`Rs ${f0(lo)}`} /><Stat label="High estimate" value={`Rs ${f0(hi)}`} /></div>
      <p className={`${muted} mt-2`}>Indicative consultancy estimates: application Rs 1,000-5,000, testing about Rs 30,000-70,000 per category, 3-6 months. The licence is per factory and per standard, so a brand on a contract maker leans on the maker&apos;s licence. Mandatory since Jan 2021; imports are down about 80% in four years. It keeps look-alike imports out but does not separate one Indian brand from another, so design, IP and brand stay the moat.</p>
    </section>
  );
}

/* 8. Where the money went and where shelf space is. */
export function ChannelFacts() {
  return (
    <section className={card}>
      <h2 className={h2}>Channels and structure in numbers</h2>
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#14171A]">FirstCry stores: 1,190</h3>
          <Bar label="Franchise" value={653} max={1190} /><Bar label="Company-owned" value={537} max={1190} />
          <Bar label="Offline share of India sales" value={22} max={100} text="22%" /><Bar label="Own brands share of India sales" value={58} max={100} text="over 58%" tone="#D93A0F" />
          <p className={muted}>Rabitat runs six units inside Hamleys; Ariro is in 43 Hamleys stores.</p>
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[#14171A]">Reach and structure</h3>
          <Bar label="Quick-commerce cities covered" value={477} max={500} /><Bar label="Toy makers (RevenueBase)" value={134} max={150} /><Bar label="Toy stores and wholesale hubs" value={29000} max={30000} />
          <Bar label="Funds raised: makers and B2B vs brands" value={2.7} max={3} text="2.7x" tone="#B3261E" />
          <p className={muted}>Wholesalers quote 10-20% margin on budget toys and 20-40% on branded educational toys (general benchmarks). IndiaMART lists plastic toys at Rs 19-80 and battery toys at Rs 100-300: do not fight the local shelf; do not build the factory.</p>
        </div>
      </div>
    </section>
  );
}

/* ---------- Any other sector: same tools, fed by the generated thesis where it has data ---------- */
const NONE = <p className={muted}>The engine found no data for this chart. Treat it as monitor-only; nothing is filled in.</p>;

export function SectorDashboard({ doc, industry }: { doc: ThesisDocument | null; industry: string }) {
  const ms = doc?.marketSizing;
  const base = ms?.scenarios?.[1];
  const [mkt, setMkt] = useState(0), [g, setG] = useState(0), [yrs, setYrs] = useState(8), [tgt, setTgt] = useState(500), [retail, setRetail] = useState(true);
  const [seeded, setSeeded] = useState(false);
  if (!seeded && ms && base) { setSeeded(true); setMkt(Math.round(ms.bottomUpTotalRetail || 0)); setG(base.cagrPct || 0); }
  const horizon = mkt * Math.pow(1 + g / 100, yrs);
  const need = tgt * (retail ? 2 : 1);
  const share = horizon > 0 ? (need / horizon) * 100 : 0;
  const cos = [...(doc?.companies ?? [])].sort((a, b) => b.centreScore - a.centreScore).slice(0, 12);
  const status: Record<string, number> = {};
  (doc?.companies ?? []).forEach((c) => { status[c.funnelStatus] = (status[c.funnelStatus] ?? 0) + 1; });
  const vr = doc?.ventureReturns;
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>{industry}: market headroom calculator</h2>
        <p className={`${muted} mt-1`}>{ms ? 'Prefilled from the generated thesis (bottom-up retail market, base-case growth). Change any input.' : 'No generated thesis yet, so enter your own market size. Nothing is assumed.'}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-4"><Num label="Market today (cr)" value={mkt} onChange={setMkt} step={500} min={0} /><Num label="Growth a year %" value={g} onChange={setG} step={0.5} min={0} max={60} />
          <Slider label={`Years: ${yrs}`} value={yrs} onChange={setYrs} min={3} max={12} /><Num label="Brand revenue target (cr)" value={tgt} onChange={setTgt} step={100} min={50} /></div>
        <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" className="h-4 w-4 accent-[#17694A]" checked={retail} onChange={(e) => setRetail(e.target.checked)} />Convert brand revenue to retail value (x2)</label>
        <div className="mt-3 grid grid-cols-2 gap-2"><Stat label="Market at horizon, cr" value={mkt ? f0(horizon) : 'enter market'} /><Stat label="Share a winner needs" value={mkt ? `${share.toFixed(1)}%` : 'n/a'} /></div>
      </section>
      <section className={card}>
        <h2 className={h2}>Market scenarios from the thesis</h2>
        {!base ? NONE : <div className="mt-3 space-y-3">{ms!.scenarios.map((sc) => { const mx = Math.max(...ms!.scenarios.map((q) => q.tamHorizonRetail), 1); return (
          <div key={sc.label} className="space-y-1.5"><div className="text-xs font-semibold text-[#14171A]">{sc.label} · {sc.cagrPct}% a year</div>
            <Bar label="Total market at horizon" value={sc.tamHorizonRetail} max={mx} /><Bar label="Serviceable (addressable and reachable)" value={sc.samHorizonRetail} max={mx} tone="#17694A" /><Bar label="Brand revenue a leader could win" value={sc.somBrandNetRevenue} max={mx} tone="#D93A0F" /></div>); })}</div>}
        {ms && ms.demographicTiers?.length > 0 && <><h3 className="mt-4 text-sm font-semibold text-[#14171A]">Spend by tier</h3><div className="mt-2 space-y-2">{ms.demographicTiers.map((t) => <Bar key={t.tier} label={`${t.tier} (${t.sharePct}% of people)`} value={t.totalSpend} max={Math.max(...ms.demographicTiers.map((q) => q.totalSpend), 1)} />)}</div></>}
        {ms?.denominatorAuditWarning && <p className={`${muted} mt-3`}>{ms.denominatorAuditWarning}</p>}
      </section>
      <section className={card}>
        <h2 className={h2}>Companies found: score and uncertainty</h2>
        {cos.length === 0 ? NONE : <><div className="mt-3 space-y-3">{cos.map((c) => (
          <div key={c.id} className="text-xs"><div className="flex justify-between"><span className="text-[#14171A]">{c.companyName} <span className="text-[#3F4542]">· {c.funnelStatus.replace(/_/g, ' ')}</span></span><span className="font-mono">{Math.round(c.centreScore)} ({Math.round(c.minScore)}-{Math.round(c.maxScore)})</span></div>
            <div className="relative h-2.5 bg-[#E4EAE7] mt-1"><div className="absolute h-2.5 bg-[#14171A]/35" style={{ left: `${c.minScore}%`, width: `${Math.max(0, c.maxScore - c.minScore)}%` }} /><div className="absolute top-[-2px] h-3.5 w-0.5 bg-[#D93A0F]" style={{ left: `${c.centreScore}%` }} /></div></div>))}</div>
          <h3 className="mt-4 text-sm font-semibold text-[#14171A]">Funnel outcome</h3>
          <div className="mt-2 space-y-2">{Object.entries(status).map(([k, v]) => <Bar key={k} label={k.replace(/_/g, ' ')} value={v} max={doc!.companies.length} text={String(v)} />)}</div>
          <p className={`${muted} mt-2`}>Bar = known-evidence range (unknowns at 1 and at 5); marker = centre score. Wide bars mean thin evidence.</p></>}
      </section>
      <section className={card}>
        <h2 className={h2}>Channel economics from the thesis</h2>
        {!doc?.distribution?.channelWaterfalls?.length ? NONE : <div className="mt-3 space-y-2">{doc.distribution.channelWaterfalls.map((w) => <Bar key={w.channel} label={`${w.channel} · ${w.evidenceClass}`} value={w.contributionBeforeMarketingPct} max={100} text={`${w.contributionBeforeMarketingPct}%`} tone={w.contributionBeforeMarketingPct >= 35 ? '#17694A' : w.contributionBeforeMarketingPct >= 30 ? '#14171A' : '#B3261E'} />)}<p className={muted}>Contribution before marketing. Sauce gate: 35%+ on owned channels; kill below 30%.</p></div>}
      </section>
      <section className={card}>
        <h2 className={h2}>Venture outcomes at Sauce terms</h2>
        {!vr?.outcomes?.length ? NONE : <><p className={`${muted} mt-1`}>Expected multiple <strong className="text-[#14171A]">{vr.expectedMoic.toFixed(2)}x</strong>. Probabilities are illustrative judgements.</p>
          <div className="mt-3 space-y-2">{vr.outcomes.map((o) => <Bar key={o.id} label={`${o.outcome} · ${o.probabilityPct}% chance`} value={o.moic} max={Math.max(...vr.outcomes.map((q) => q.moic), 1)} text={`${o.moic.toFixed(2)}x`} tone={o.moic >= 1 ? '#17694A' : '#B3261E'} />)}</div>
          {vr.entryPriceSensitivity?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{vr.entryPriceSensitivity.map((e) => <div key={e.entryPostMoney} className="border border-[#B8C2BD] bg-white/60 px-3 py-2 text-xs"><span className="font-mono font-bold">{e.expectedMoic.toFixed(1)}x</span> at {e.entryPostMoney} post</div>)}</div>}</>}
      </section>
      <PathTo1000 starts={[{ name: 'Custom', cr: 30 }]} />
      <RepeatLab generic />
      <ReturnGrid generic />
    </div>
  );
}

export function Dashboard() {
  return <div className="space-y-6"><SpendModel /><PathTo1000 /><RepeatLab /><ReturnGrid /><ExportSplit /><ChannelFacts /><BisEstimator /><PriorityLab /></div>;
}
