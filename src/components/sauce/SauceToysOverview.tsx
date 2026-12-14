'use client';

// Active-thesis overview for Sauce x Toys: the 22-page thesis as dashboards. Every number is from the thesis/deck.
// Each tile links to the page and slide it comes from, and opens the worked math in the Research Copilot.
import React from 'react';
import { ToysPicks } from './ToysPicks';
import { Columns, Funnel, GREEN, GOLD, Heat, HBars, Kpi, ORANGE, PLUM, PairBars, Stacked, Tile } from './SauceDashKit';

interface Props {
  onOpenPage: (page: number, mode: '22p' | '13s') => void;
  onExplain: (entryId: string) => void;
  onGo: (tab: string) => void;
}

function Group({ n, title, note }: { n: string; title: string; note: string }) {
  return (
    <div className="pt-2">
      <div className="font-mono text-[10.5px] tracking-wider text-[#5F1138] font-semibold">{n}</div>
      <h2 className="font-display text-lg font-semibold text-[#111318] leading-tight">{title}</h2>
      <p className="text-xs text-[#52525B] mt-0.5">{note}</p>
    </div>
  );
}

export function SauceToysOverview({ onOpenPage, onExplain, onGo }: Props) {
  const t = (id: string) => () => onExplain(id);
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-[#2B0D2C] text-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-[#E0A526]">
          <span>Investment committee verdict</span><span className="text-white/40">·</span><span>December 2026</span>
        </div>
        <h2 className="mt-2 font-display text-2xl sm:text-[28px] leading-tight font-semibold max-w-3xl">
          Conditional yes: back a learning-led, India-made toy brand whose product gets used up, and enter under ₹80 Cr.
        </h2>
        <p className="mt-2 text-sm text-white/75 max-w-3xl">
          India’s toy market doubles to ₹39,150 Cr by 2034, Indian BIS factories beat China on landed cost in 6 of 6 categories, and repeat orders fund the model. Write one ₹4–5 Cr cheque into Kalakaram or FundooLabs once five 100-day gates pass.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpenPage(1, '22p')} className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold transition">Open the 22-page thesis</button>
          <button type="button" onClick={() => onOpenPage(1, '13s')} className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold transition">Open the 13-slide deck</button>
          <button type="button" onClick={() => onGo('copilot')} className="rounded-lg bg-[#E0A526] hover:bg-[#cf9620] text-[#14171A] px-3 py-1.5 text-xs font-semibold transition">Ask a question</button>
        </div>
      </section>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
        <Kpi value="₹39,150 Cr" label="2034 base market" sub="from ₹18,900 Cr · 9.5% CAGR" />
        <Kpi value="6 of 6" label="categories India beats China" sub="landed cost, −23% to −68%" />
        <Kpi value="64 → 5" label="brands screened to picks" sub="2 funded leads + 3 unfunded" />
        <Kpi value="74,009" label="ratings audited" sub="+ n=38 parents, 268 Zepto SKUs" />
        <Kpi value="0.84 → 2.52×" label="LTV:CAC, 1 to 3 orders" sub="repeat is the model" />
        <Kpi value="4.79×" label="expected MOIC at ₹60 Cr" sub="10–20× per winner at the cap" />
      </div>

      <ToysPicks onOpenPage={onOpenPage} />

      <Group n="01 · MARKET" title="A market that doubles, with a small share needed" note="Conservative base: the floor of four published estimates." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tile title="Market scenarios" claim="₹18,900 Cr today, ₹39,150 Cr by 2034 in the base case" where={{ page: 3, slide: 2 }} onPage={onOpenPage} onMath={t('market-size')}>
          <Columns unit="" data={[
            { label: '2026 base', value: 18900, text: '₹18.9k', tone: '#71717A' },
            { label: '2034 low', value: 26226, text: '₹26.2k', sub: '4.2%', tone: '#8B6B8C' },
            { label: '2034 mid', value: 31000, text: '₹31.0k', sub: '6.4%', tone: '#6B3A6D' },
            { label: '2034 base', value: 39150, text: '₹39.2k', sub: '9.5%', tone: PLUM },
            { label: '2034 high', value: 48493, text: '₹48.5k', sub: '12.5%', tone: ORANGE },
          ]} />
          <p className="mt-2 text-[11px] text-[#52525B]">Amounts in ₹ Cr. A ₹1,000 Cr brand is 2.55% of the 2034 base.</p>
        </Tile>
        <Tile title="Bottom-up SAM" claim="Urban households give a ₹1,363 Cr learning SAM that triples by 2034" where={{ page: 4, slide: 2 }} onPage={onOpenPage} onMath={t('bottom-up-sam')}>
          <HBars data={[
            { label: 'Urban households × kids × spend', text: '₹9,360 Cr', value: 9360, tone: '#A1A1AA' },
            { label: '× 35% learning × 80% reach', text: '₹2,621 Cr', value: 2621, tone: '#6B3A6D' },
            { label: '× 52% brand-net revenue', text: '₹1,363 Cr', value: 1363, tone: PLUM },
            { label: '2034 brand-net SAM', text: '₹5,074 Cr', value: 5074, tone: ORANGE },
          ]} max={9360} />
          <p className="mt-2 text-[11px] text-[#52525B]">Cross-check: three household tiers sum to ₹18,925 Cr vs the ₹18,900 Cr base (+0.13%).</p>
        </Tile>
      </div>

      <Group n="02 · WHY INDIA CAN WIN" title="Policy and cost have turned in favour of Indian makers" note="Licensed Indian plants are protected and cheaper." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tile title="Trade flip, US$ M" claim="From a $168M deficit to a $152M surplus in six years" where={{ page: 5, slide: 3 }} onPage={onOpenPage} onMath={t('trade-flip')}>
          <Columns data={[
            { label: 'Imports FY19–20', value: 372, tone: '#A1A1AA' },
            { label: 'Imports FY25–26', value: 232, tone: '#71717A' },
            { label: 'Exports FY19–20', value: 204, tone: '#C9B27C' },
            { label: 'Exports FY25–26', value: 385, tone: GOLD },
            { label: 'China finished FY19–20', value: 235, tone: '#C98B7A' },
            { label: 'China finished FY25–26', value: 40, tone: ORANGE },
          ]} height={130} />
        </Tile>
        <Tile title="Landed cost, ₹ per unit" claim="Indian BIS factories win 6 of 6 categories against China landed" where={{ page: 6, slide: 3 }} onPage={onOpenPage} onMath={t('landed-cost')}>
          <PairBars aLabel="China landed (1.98× FOB)" bLabel="India ex-factory" rows={[
            { label: 'Plastic blocks', a: 339, b: 110, note: '−68%' },
            { label: 'Craft kit', a: 458, b: 175, note: '−62%' },
            { label: 'Peg puzzle', a: 273, b: 120, note: '−56%' },
            { label: 'Plush 30cm', a: 429, b: 210, note: '−51%' },
            { label: 'STEM kit', a: 528, b: 309, note: '−42%' },
            { label: 'Wood stacker', a: 489, b: 375, note: '−23%' },
          ]} />
        </Tile>
      </div>

      <Group n="03 · CONSUMER AND CHANNEL" title="Repeat, not the first sale, makes the money" note="Primary audits: 74,009 ratings, 268 live Zepto SKUs, n=38 parents." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tile title="Spend by age band" claim="Ages 2–8 hold 58% of spend, and 5–8 re-buy the most" where={{ page: 8, slide: 4 }} onPage={onOpenPage} onMath={t('age-cohorts')}>
          <Stacked parts={[
            { label: '0–2', pct: 9.5, tone: '#A1A1AA', sub: 'repeat 1.1×' },
            { label: '2–5', pct: 27.6, tone: '#6B3A6D', sub: 'repeat 2–3×' },
            { label: '5–8', pct: 29.9, tone: ORANGE, sub: 'repeat 3–4× (best)' },
            { label: '8–12', pct: 33.1, tone: PLUM, sub: 'repeat 2–2.5×' },
          ]} />
        </Tile>
        <Tile title="Contribution per ₹899 toy" claim="A repeat D2C order earns about 44× a paid first order" where={{ page: 9, slide: 6 }} onPage={onOpenPage} onMath={t('channel-cm2')}>
          <HBars unit="" data={[
            { label: 'D2C repeat order', text: '₹368', value: 368, tone: GREEN },
            { label: 'Amazon under ₹1,000', text: '₹234', value: 234, tone: '#4F7A70' },
            { label: 'Offline (Hamleys / GT)', text: '₹222', value: 222, tone: '#7FA59C' },
            { label: 'Quick commerce', text: '₹194', value: 194, tone: '#A7C4BD' },
            { label: 'D2C paid first order', text: '₹8', value: 8.4, tone: ORANGE },
          ]} />
        </Tile>
        <Tile title="24-month LTV:CAC" claim="One paid order loses money; three orders clear 2.5×" where={{ page: 20, slide: 6 }} onPage={onOpenPage} onMath={t('ltv-cac')}>
          <Heat cols={['1 order', '1.5', '2', '3', '4']} rows={[
            { label: '₹350 organic', vals: [1.08, 1.62, 2.16, 3.24, 4.32] },
            { label: '₹450 base', vals: [0.84, 1.26, 1.68, 2.52, 3.36] },
            { label: '₹550 high ad', vals: [0.69, 1.03, 1.37, 2.06, 2.75] },
          ]} />
        </Tile>
        <Tile title="Quality, from 74,009 ratings" claim="Electronics and unsealed slime fail 14–26%; screen-free kits 3–4%" where={{ page: 10, slide: 5 }} onPage={onOpenPage} onMath={t('ratings-audit')}>
          <HBars unit="%" data={[
            { label: 'Clapstore Spark Switch', value: 26, sub: '1–2★', tone: ORANGE },
            { label: 'FundooLabs Blobbie slime', value: 23, sub: '1–2★', tone: '#D9693F' },
            { label: 'Ages 0–2 band', value: 16.4, sub: '1–2★', tone: '#C98B7A' },
            { label: 'Ages 5–8 band', value: 14.2, sub: '1–2★', tone: '#C98B7A' },
            { label: 'Skillmatics Search & Find', value: 4, sub: '1–2★', tone: GREEN },
          ]} max={30} />
        </Tile>
      </div>

      <Group n="04 · WHO TO BACK" title="Five picks out of 64 brands, ranked on PLAY" note="Rules in order: raised over ₹2.5 Cr out, OEMs out, heirloom wood and closed electronics out, then score." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tile title="Screening funnel" claim="64 firms in, five out" where={{ page: 13, slide: 8 }} onPage={onOpenPage} onMath={t('funnel')}>
          <Funnel steps={[
            { label: 'Brands screened', n: 64 }, { label: 'Raised under ₹2.5 Cr', n: 17 }, { label: 'Clean MCA filings and model', n: 11 }, { label: 'Survived wood and QA cuts', n: 8 }, { label: 'Picks: 2 funded leads + 3 unfunded', n: 5 },
          ]} />
        </Tile>
        <Tile title="PLAY score, out of 20" claim="Kalakaram (15) and FundooLabs (14) lead; * = estimate pending data room" where={{ page: 14, slide: 8 }} onPage={onOpenPage} onMath={t('play-framework')}>
          <HBars max={20} data={[
            { label: '#1 Kalakaram', sub: '₹60L raised · 0 Meta ads', value: 15, text: '15', tone: PLUM },
            { label: '#2 FundooLabs', sub: '₹66L raised · 0 Meta ads', value: 14, text: '14', tone: PLUM },
            { label: '#3 STEMPlay Labs', sub: 'unfunded', value: 13, text: '13*', tone: '#6B3A6D' },
            { label: '#4 CocoMoco Kids', sub: 'unfunded', value: 12, text: '12*', tone: '#6B3A6D' },
            { label: '#5 Nesta Toys', sub: 'provisional · swap at ≥12', value: 9, text: '9', tone: '#A1A1AA' },
          ]} />
        </Tile>
        <Tile title="Margin vs ad spend" claim="Owned IP earns 69–76% gross margin with no ad burn; ad-led brands bleed" where={{ page: 11, slide: 7 }} onPage={onOpenPage} onMath={t('moat-vs-trader')} wide>
          <PairBars aLabel="Gross margin %" bLabel="Paid ads % of sales" aTone={GREEN} bTone={ORANGE} rows={[
            { label: 'Kalakaram (IP)', a: 76, b: 0, note: '0% ads' },
            { label: 'FundooLabs (refills)', a: 69, b: 0, note: '0% ads' },
            { label: 'Smartivity (STEM)', a: 66, b: 6, note: '6% ads' },
            { label: 'Skillmatics (brand)', a: 80, b: 26, note: '26% ads' },
            { label: 'Urban Tots (OEM)', a: 37, b: 1, note: '1% ads' },
          ]} />
        </Tile>
      </div>

      <Group n="05 · RETURNS AND GATES" title="Entry price is the lever; five gates before the cheque" note="Exit comps cap at 1.5–2.0× sales, so we pay less and finance stock with debt." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tile title="Return per winner at the ₹100 Cr cap" claim="₹5 Cr buys 5.0% (3.3% diluted): a ₹1,000 Cr brand returns 10–20×" where={{ page: 21, slide: 12 }} onPage={onOpenPage} onMath={t('return-bridge')}>
          <Columns unit="×" height={120} data={[
            { label: 'Exit at 1.5× sales', sub: '₹1,500 Cr', value: 10.0, text: '10.0×', tone: '#6B3A6D' },
            { label: 'Exit at 2.0× sales', sub: '₹2,000 Cr', value: 13.3, text: '13.3×', tone: PLUM },
            { label: 'Exit at 3.0× sales', sub: '₹3,000 Cr', value: 19.9, text: '19.9×', tone: ORANGE },
          ]} />
        </Tile>
        <Tile title="Expected MOIC by entry valuation" claim="Walk away above ₹80 Cr post: expected return falls to 2.40× at ₹120 Cr" where={{ page: 21, slide: 12 }} onPage={onOpenPage} onMath={t('expected-moic')}>
          <Columns unit="×" height={120} data={[
            { label: '₹40 Cr', value: 7.19, text: '7.19×', tone: GREEN },
            { label: '₹60 Cr base', value: 4.79, text: '4.79×', tone: GREEN },
            { label: '₹80 Cr ceiling', value: 3.59, text: '3.59×', tone: GOLD },
            { label: '₹120 Cr', value: 2.4, text: '2.40×', tone: ORANGE },
          ]} />
        </Tile>
        <Tile title="Five 100-day gates" claim="Each risk has a pass bar and a fallback before capital moves" where={{ page: 22, slide: 12 }} onPage={onOpenPage} onMath={t('hundred-day-gates')} wide>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Repeat', '≥ 1.5× at 90 days', 'Else back offline depleting crafts only'],
              ['Cash cycle', '< 60 days Hamleys / GT', 'Else re-rank slate'],
              ['Entry price', '≤ ₹80 Cr post', 'Else tranche or pass'],
              ['Quality', '< 10% 1–2★', 'Else fix packaging first'],
              ['Channel CM2', '> 10% after take rate', 'Else drop the channel'],
            ].map(([k, bar, fb]) => (
              <div key={k} className="rounded-xl border border-[#E5E2DC] bg-[#FAF8F4] p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">{k}</div>
                <div className="mt-1 text-[13px] font-semibold text-[#111318] leading-snug">{bar}</div>
                <div className="mt-1 text-[11px] text-[#52525B] leading-snug">Plan B: {fb}</div>
              </div>
            ))}
          </div>
        </Tile>
      </div>
    </div>
  );
}
