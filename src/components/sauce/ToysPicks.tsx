'use client';

// The five picks: right to win and inflection point. Everything is taken from thesis pages 15-18
// ("Right to Win" bullets and the pre-term-sheet kill/pass gates). The inflection point is the trigger that decides the pick.
import React from 'react';

interface Pick { n: string; name: string; slot: string; play: string; page: number; win: string[]; inflection: string; gates: string }

const PICKS: Pick[] = [
  { n: '1', name: 'Kalakaram', slot: 'Funded lead #1 · ₹60L raised', play: '15/20', page: 15,
    win: ['Third-generation craft founders using a 50-year Sadar Bazaar craft-supply chain for raw-material cost', '105+ DIY craft kits that get used up (~75.6% modelled D2C gross margin, no mould capex)', 'Every Amazon SKU under ₹1,000 with −12.8% discounting', '80% offline (45% Hamleys, 35% general trade) with 0 Meta ads'],
    inflection: 'Working capital: 23.4% of D2C SKUs are out of stock at 0 ads, so Sauce’s ₹5 Cr cheque unlocks stockouts and quick-commerce gifting, growing online from about 10% to 40%.',
    gates: 'Hamleys sale-or-return under 60 days (over 90 triggers a re-rank) · audited FY25 revenue ₹5 Cr+ · repeat ≥1.5× at 90 days' },
  { n: '2', name: 'FundooLabs', slot: 'Funded lead #2 · ₹66L raised', play: '14/20', page: 16,
    win: ['Razor-and-blade refills: #29 Amazon 1L PVA glue refill (₹499, 4.3★), repeated at full MRP', '78% of D2C sales at full MRP; 100% of Amazon under ₹1,000; 0 Meta ads', 'Verified BIS 7300113797 and trademark filed', 'Live on Blinkit and Zepto; claims 3,000+ offline stores'],
    inflection: 'Packaging QA: leak-proof induction seals bring slime defect rates under 10% 1–2★ (above 16% needs the fix before any cheque), which turns the refill loop into repeat.',
    gates: 'Audited FY25 and FY26 YTD P&L · defect rate under 10% 1–2★ · 6-month refill repeat and offline debtor days' },
  { n: '3', name: 'STEMPlay Labs', slot: 'Unfunded #3 · ₹0 raised', play: '13/20 est.', page: 17,
    win: ['Owned, patent-pending Made-in-India WonderBriks and PictoMath (maths card ladder, Levels 1–3)', 'Cultural sets (Veer Hanuman, ₹999) without Disney-style royalties', 'Founder Aditi Prasad: strong curriculum and IP background'],
    inflection: 'Funskool national retail distribution, signed 26 Oct 2026: six months of sell-through and re-orders decide whether it scales.',
    gates: 'Track 6 months of Funskool sell-through and re-order velocity · confirm the tie-up is distribution only (no equity or ROFR)' },
  { n: '4', name: 'CocoMoco Kids', slot: 'Unfunded #4 · ₹0 raised', play: '12/20 est.', page: 17,
    win: ['14-year brand (2012) built without VC money, with deep parent trust', 'Proprietary mascot Coco on Travel, World, India and Map activity boxes', 'Flat-pack 5%-GST kits at ₹264–₹599, inside Amazon’s 0% referral zone and the birthday return-gift price band'],
    inflection: 'Already at 600+ units a month on Amazon at a ₹264 average price; the step up is cleaning up the entity and showing second-box repeat and a ₹100 Cr+ ambition.',
    gates: 'FY24–26 audited financials and entity consolidation · second-box repeat rate · founder ambition to scale' },
  { n: '5', name: 'Nesta Toys', slot: 'Unfunded #5 · provisional', play: '9/20', page: 18,
    win: ['Only unfunded pick with filed revenue: ₹1–10 Cr in FY25, +326%', '35,000+ orders, 4.4★ on Amazon, 500+ artisans, Zepto Nova C1'],
    inflection: 'Its wooden hero stalled at ₹1,499 and it slid into ₹399 fidgets, so the swap rule decides it: replace with any unfunded learning-led startup scoring 12/20 or more with verified revenue.',
    gates: 'Swap rule at ≥12/20 PLAY · confirm the founder operator · FY25 borrowing up 378%' },
];

export function ToysPicks({ onOpenPage }: { onOpenPage: (page: number, mode: '22p' | '13s') => void }) {
  return (
    <section aria-label="The five picks">
      <div className="font-mono text-[10.5px] tracking-wider text-[#5F1138] font-semibold">THE FIVE PICKS</div>
      <h2 className="font-display text-lg font-semibold text-[#111318] leading-tight">Why each one can win, and the moment that decides it</h2>
      <p className="text-xs text-[#52525B] mt-0.5">From thesis pages 15–18. The inflection point is the trigger the thesis names for each pick; the gates are what must be checked before a cheque.</p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {PICKS.map((p) => (
          <article key={p.n} className="rounded-2xl border border-[#E5E2DC] bg-white p-4 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">#{p.n} · {p.slot}</div>
                <h3 className="font-display text-base font-semibold text-[#111318]">{p.name}</h3>
              </div>
              <span className="rounded-md bg-[#2B0D2C] px-2 py-1 font-mono text-[10.5px] font-semibold text-white whitespace-nowrap">PLAY {p.play}</span>
            </div>
            <div className="mt-3 font-mono text-[10px] uppercase tracking-wider text-[#233E39] font-semibold">Right to win</div>
            <ul className="mt-1 list-disc pl-4 space-y-1 text-[12.5px] text-[#14171A]">{p.win.map((w) => <li key={w}>{w}</li>)}</ul>
            <div className="mt-3 rounded-lg bg-[#FDF6E7] p-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A00] font-semibold">Inflection point</div>
              <p className="mt-0.5 text-[12.5px] text-[#14171A]">{p.inflection}</p>
            </div>
            <p className="mt-2 text-[11px] text-[#52525B]"><b>Gates:</b> {p.gates}</p>
            <div className="mt-auto pt-3">
              <button type="button" onClick={() => onOpenPage(p.page, '22p')} className="rounded bg-[#233E39]/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#233E39] hover:bg-[#233E39] hover:text-white transition">Thesis p.{p.page}</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
