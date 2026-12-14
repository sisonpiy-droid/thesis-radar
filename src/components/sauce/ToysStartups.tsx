'use client';

// Startup-by-startup detail for the five picks and the two funded bench names, plus the 13-slide deck explained slide by slide.
// Every fact is from the 22-page thesis (pages 15-19) and the 13-slide deck; nothing is added.
import React, { useState } from 'react';
import { PdfPage } from './SauceThesisReader';

type Open = (page: number, mode: '22p' | '13s') => void;
const DECK = '/docs/Sauce_VC_Toy_Brief_Final_13Slide.pdf';

interface Startup {
  id: string; name: string; role: string; play: string; page: number; slide: number; verdict: string;
  facts: Array<[string, string]>; win: string[]; inflection: string; gates: string[]; risks: string[];
}

const STARTUPS: Startup[] = [
  { id: 'kalakaram', name: 'Kalakaram', role: 'Funded lead #1', play: '15/20', page: 15, slide: 9,
    verdict: 'India’s closest KiwiCo analogue inside Sauce’s mandate: profitable craft consumables with zero Meta ad spend.',
    facts: [['Entity', 'Kalakaram India Pvt Ltd (inc. Mar 2022, Gurugram / Manesar)'], ['Founders', 'Chaitanya Malhotra (CEO) and father Kamal Malhotra, third-generation craft entrepreneurs'], ['Funding', '₹60L at ₹10 Cr post, 6% (Shark Tank S3 Ep 6; Namita, Peyush, Anupam). Tracxn May 2025: US$70.5K'], ['Revenue', '₹5 Cr+ FY25, +37.6% YoY (₹3.7 Cr FY24); ₹10L PAT'], ['Margin', '~75.6% modelled D2C gross margin, no steel-mould capex'], ['Channels', '80% offline: 45% across 120+ Hamleys stores, 35% general trade; Amazon 21 SKUs, D2C 105 SKUs'], ['Pricing', 'D2C median ₹767 (−11.2%); Amazon median ₹649 (−12.8%), all under ₹1,000'], ['Ads', '0 active Meta ads; 23.4% of D2C SKUs out of stock']],
    win: ['Third-generation craft supply chain (50-year Sadar Bazaar) gives a raw-material cost edge', '105+ priced DIY kits (pottery, lippan art, clay, soap/candle) that get used up, so repeat is built in', 'Every Amazon SKU sits under ₹999, inside the 0% fee zone', 'Hamleys and general-trade shelf presence shields it from pure Amazon copycats'],
    inflection: 'Working capital. Stockouts at 0 ads show demand is capital-constrained; the ₹5 Cr cheque (8.3% at ₹60 Cr post) unlocks stock and quick-commerce gifting, and online growth from ~10% to 40%.',
    gates: ['Hamleys sale-or-return share and receivable days under 60 (over 90 re-ranks the slate)', 'Audited FY25 revenue of ₹5 Cr+ and SKU-level BIS CM/L register', 'Repeat ≥1.5× at 90 days and ≥2.0× at 24 months; founder ambition to grow quick commerce and Amazon from 10% to 40%'],
    risks: ['Hamleys sale-or-return cash trap', 'Tofler not yet updated, so revenue is unaudited', '45% revenue concentration in one retailer'] },
  { id: 'fundoolabs', name: 'FundooLabs', role: 'Funded lead #2', play: '14/20', page: 16, slide: 9,
    verdict: 'A razor-and-blade refill engine: the kit is the razor, the ₹499 refill is the blade.',
    facts: [['Entity', 'FundooLabs Creative Learning Pvt Ltd (Vadodara; ex-LLP, FY24 ₹1.98 Cr)'], ['Founder', 'Naitik Chotai (ex-L&T engineer from Porbandar; founded 2016)'], ['Funding', '₹66L (Shark Tank S4, 7%, Aman Gupta deal)'], ['Compliance', 'Verified BIS 7300113797; trademark Blobbie #4971908'], ['Pricing', 'Amazon 32 SKUs, 100% under ₹1K, median ₹436 (−16.5%); D2C 59 SKUs, median ₹549 at 78% full MRP'], ['Hero SKUs', '1L PVA Slime Glue Refill ₹499 (#29 Amazon bestseller, 4.3★); Ocean World Aqua Squish refills ₹399–793 (#58 Science)'], ['Ads and reach', '0 active Meta ads; live on Blinkit and Zepto; claims 3,000+ offline stores'], ['Unit economics', '₹234 CM2 per ₹899 toy on Amazon (deck)']],
    win: ['True consumable refills: starter kit sold once, then repeats at full MRP', '78% of D2C sales at full MRP; zero ad burn', 'Verified BIS and trademark', 'Copycats exist (HOTKEI ₹249, Skillmatics) but the packaging flaw is fixable'],
    inflection: 'Packaging QA. Leaky activator bottles drive 36% of DIYScience reviews at 3★ or below; induction seals and batch QC bring slime 1–2★ under 10% and turn the refill loop into repeat.',
    gates: ['Audited FY25 and FY26 YTD P&L (growth off the ₹1.98 Cr FY24 LLP base; ₹50L ICICI charge; promoter entity Rekha Technochem)', 'Slime defect rate under 10% 1–2★ (above 16% needs an induction-seal fix before any cheque)', '1L glue and activator 6-month repeat; offline debtor days'],
    risks: ['Tofler shows blurred placeholder figures because FY25 accounts are unfiled; not a revenue contraction', 'Leak and sour-odour reviews', 'Slime and squish copycats'] },
  { id: 'stemplay', name: 'STEMPlay Labs', role: 'Unfunded pick #3', play: '13/20 est.', page: 17, slide: 10,
    verdict: 'Owned, patent-pending Indian IP, with a national distribution deal already signed.',
    facts: [['Entity', 'CIN U62099TN2024…, Chennai; launched Oct 2025'], ['Founder', 'Aditi Prasad (founder of Indian Girls Code, legal scholar turned edtech and STEM builder)'], ['Funding', '₹0 VC, so Sauce sets clean Seed terms'], ['Distribution', 'Funskool national retail distribution signed 26 Oct 2026'], ['IP', 'Patent-pending Made-in-India WonderBriks and PictoMath (maths cards, Levels 1–3); Veer Hanuman set ₹999'], ['Landed cost', '−42% versus China (₹309 vs ₹528)'], ['Traction proof', 'None yet: zero Amazon reviews across 5 initial SKUs, 0 Meta ads']],
    win: ['Owned, patent-pending interlocking bricks and a multi-level maths-card ladder give modular repeat', 'Cultural sets give Indian IP without Disney-style royalties', 'Funskool tie-up gives national shelf access'],
    inflection: 'Six months of Funskool national retail sell-through and re-order velocity decide whether it moves from option to cheque.',
    gates: ['Track 6 months of Funskool sell-through and re-order velocity', 'Confirm on the cap table that the Funskool tie-up is distribution only (no restrictive equity or ROFR)'],
    risks: ['No audited sell-through proof', 'PLAY score is an estimate pending data room'] },
  { id: 'cocomoco', name: 'CocoMoco Kids', role: 'Unfunded pick #4', play: '12/20 est.', page: 17, slide: 10,
    verdict: 'A 14-year bootstrapped brand with real Amazon velocity at the lowest price in the slate.',
    facts: [['Entity', 'Magicforest Labs / Orange Monkey Labs LLP (est. 2012); dual Pvt Ltd + LLP structure'], ['Founders', 'Shitij Malhotra and Priyanka Prabhakar (YourStory 2015)'], ['Funding', '₹0 VC, bootstrapped'], ['Velocity', '600+ units a month on Amazon hero activity kits; ~₹1.6L a month implied hero revenue'], ['Pricing', '₹264 average, range ₹264–599; flat-pack 5% GST; BIS 8100108899'], ['Filings', 'FY20 MCA is the latest (stale)']],
    win: ['14 years of organic parent trust without VC burn', 'Proprietary mascot Coco across Travel, World, India and Map activity boxes', 'Compact kits sit in Amazon’s 0% referral zone and the birthday return-gift sweet spot, and are bought as multi-box sets'],
    inflection: 'Proving it can be a ₹100 Cr+ company: updated FY24–26 audited financials and entity consolidation, then second-box repeat.',
    gates: ['Pull FY24–26 audited financials and an entity consolidation plan', 'Verify second-box repeat rate and founder ambition to scale to ₹100 Cr+'],
    risks: ['Stale FY20 filings', 'Two-entity structure needs clean-up', 'Low ticket (~₹1.6L a month visible)'] },
  { id: 'nesta', name: 'Nesta Toys', role: 'Unfunded #5 (provisional)', play: '9/20', page: 18, slide: 10,
    verdict: 'Holds the last slot only because it is the one unfunded pick with filed revenue.',
    facts: [['Entity', 'CIN U36999KA2021PTC155175, Bengaluru; ₹0 VC'], ['Revenue', '₹1–10 Cr FY25, +326% YoY'], ['Traction', '35,000+ orders, 4.4★ Amazon average, 500+ artisans, Zepto Nova C1'], ['Debt', 'FY25 borrowing +378%'], ['Product shift', '₹1,499 wooden hero stalled (undercut by SAMVARDHAN 300+/mo and SHINETOY ₹609); pivoted to ~37 Meta ads on ₹399 fidgets'], ['Discounting', 'D2C 129 SKUs, 98.4% discounted (−29.2%)'], ['Founder', 'Unconfirmed: Startup India lists Neha Makdey / IIM-B; brand story names Praful']],
    win: ['Only unfunded startup with filed FY25 revenue at scale', 'Large order base at 4.4★ with an artisan network'],
    inflection: 'The swap rule. Replace it immediately with any unfunded learning-led startup scoring 12/20 or more on PLAY with verified revenue.',
    gates: ['Swap rule at ≥12/20 PLAY with verified revenue', 'Confirm the founder operator', 'Explain the +378% borrowing jump'],
    risks: ['Generic ₹399 fidgets score 1/5 on IP', 'Torn-box reviews', 'Heavy discounting'] },
  { id: 'gubbachhi', name: 'Gubbachhi', role: 'Funded bench #1', play: '13/20', page: 18, slide: 11,
    verdict: 'Top-decile cultural taste, parked only because the funded lane is full at 2 of 2.',
    facts: [['Entity', 'Hardumama Pvt Ltd, Bengaluru'], ['Funding', '₹2.0 Cr: ₹50L (Oct 2025) + ₹1.5 Cr (May 2026) via D2C Insider Super Angels'], ['Compliance', 'Verified BIS CM/L-6200269312'], ['Product', '4.7★ Ramayana Puzzle ₹999, Stamp ART ₹799; 29 FirstCry SKUs'], ['Quick commerce', '0 of 3 (absent from Blinkit, Zepto and Instamart)'], ['Ads', '~47 active Meta ads, the heaviest paid load in the set']],
    win: ['Top-decile cultural taste and ratings', 'Open quick-commerce lane (not yet listed)'],
    inflection: 'Steps up if Kalakaram or FundooLabs fails a Week-1 gate and the funded lane opens.',
    gates: ['Funded lane currently full (2/2)', 'Co-founder Pallavi Shetty’s LinkedIn lists a concurrent Aditya Birla job (Jan 2025–present)'],
    risks: ['13 Channapatna peg-doll clones', 'Heaviest paid ad spend'] },
  { id: 'clapstore', name: 'Clapstore Toys', role: 'Funded bench #2', play: '11/20', page: 18, slide: 11,
    verdict: 'Real velocity and profit, held back by a quality cliff and discount dependence.',
    facts: [['Entity', 'Clapstore Pvt Ltd, Pune'], ['Funding', 'WTFund plus Shark Tank S4 all-Shark ₹1 Cr at ₹10 Cr; a 2025 deck cites a ₹10 Cr round to verify'], ['Revenue', '₹4.4 Cr+ FY25 at 18% EBITDA'], ['Team', 'WTFund VC Vivek Kamath joined as third co-founder Oct 2026'], ['Quality', 'Spark Switch 3.6★ with 26% 1–2★ (beaten by Curio Switch at 4.2★)'], ['Discounting', '−51% to −52%']],
    win: ['Profitable early scale with VC-backed co-founding team'],
    inflection: 'Fixing the Spark Switch hardware defect and discount dependence, and the funded lane opening.',
    gates: ['Funded lane full (verify the 2025 deck ₹10 Cr round closed or not)', 'Defect cliff on the glued-battery switch'],
    risks: ['Live Amazon audit caught it cloning Panda’s Box (Mantra Krishna #5, Ganesha, Sound Book)', '26% 1–2★ on the hero hardware'] },
];

export function ToysStartups({ onOpenPage }: { onOpenPage: Open }) {
  const [id, setId] = useState(STARTUPS[0].id);
  const s = STARTUPS.find((x) => x.id === id)!;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-semibold text-[#111318]">Seven startups, one by one</h2>
        <p className="text-sm text-[#52525B]">The five picks plus the two funded bench names, from thesis pages 15–18 and slides 9–11.</p>
      </div>
      <div role="tablist" aria-label="Startup" className="flex flex-wrap gap-1.5">
        {STARTUPS.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === id} type="button" onClick={() => setId(x.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${x.id === id ? 'bg-[#2B0D2C] text-white border-[#2B0D2C]' : 'bg-white border-[#E5E2DC] text-[#14171A] hover:bg-[#F5F2EB]'}`}>
            {x.name}
          </button>
        ))}
      </div>
      <article className="rounded-2xl border border-[#E5E2DC] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">{s.role}</div>
            <h3 className="font-display text-2xl font-semibold text-[#111318]">{s.name}</h3>
            <p className="mt-1 max-w-2xl text-sm text-[#3F3F46]">{s.verdict}</p>
          </div>
          <span className="rounded-lg bg-[#2B0D2C] px-3 py-1.5 font-mono text-xs font-semibold text-white">PLAY {s.play}</span>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[#EFECE6] overflow-hidden">
            <table className="w-full text-xs"><tbody>
              {s.facts.map(([k, v]) => <tr key={k} className="border-t first:border-t-0 border-[#EFECE6] align-top"><th className="w-28 bg-[#FAF8F4] px-2.5 py-1.5 text-left font-mono text-[10px] uppercase tracking-wider text-[#5F1138]">{k}</th><td className="px-2.5 py-1.5 text-[#14171A]">{v}</td></tr>)}
            </tbody></table>
          </div>
          <div className="space-y-3">
            <div><div className="font-mono text-[10px] uppercase tracking-wider text-[#233E39] font-semibold">Right to win</div><ul className="mt-1 list-disc pl-4 space-y-1 text-[13px]">{s.win.map((w) => <li key={w}>{w}</li>)}</ul></div>
            <div className="rounded-lg bg-[#FDF6E7] p-3"><div className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A00] font-semibold">Inflection point</div><p className="mt-0.5 text-[13px]">{s.inflection}</p></div>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2 text-[13px]">
          <div><div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Gates before a cheque</div><ul className="mt-1 list-disc pl-4 space-y-1">{s.gates.map((g) => <li key={g}>{g}</li>)}</ul></div>
          <div><div className="font-mono text-[10px] uppercase tracking-wider text-[#B3261E] font-semibold">Risks</div><ul className="mt-1 list-disc pl-4 space-y-1">{s.risks.map((g) => <li key={g}>{g}</li>)}</ul></div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => onOpenPage(s.page, '22p')} className="rounded-lg bg-[#233E39] px-2.5 py-1.5 font-semibold text-white hover:bg-[#192E2A]">Thesis page {s.page}</button>
          <button type="button" onClick={() => onOpenPage(s.slide, '13s')} className="rounded-lg bg-[#5F1138] px-2.5 py-1.5 font-semibold text-white hover:bg-[#470C29]">Deck slide {s.slide}</button>
        </div>
      </article>
    </div>
  );
}

const SLIDES: Array<{ title: string; says: string; why: string }> = [
  { title: 'Cover: is there room for a scaled toy brand?', says: 'The question the whole deck answers: can a learning-led, India-first toy that gets used up and stays under ₹1,000 become a ₹1,000 Cr revenue brand? It states the mandate up front: entry under ₹100 Cr, cheque ₹4–5 Cr, raised ≤₹2.5 Cr.', why: 'Frames the pitch inside Sauce’s own filters, so every later slide is judged against them.' },
  { title: 'Market opportunity: ₹18,900 Cr to ₹39,150 Cr', says: 'India’s toy market is ₹18,900 Cr in 2026 and reaches ₹39,150 Cr by 2034 in the base case (₹26,226 Cr low, ₹48,493 Cr high). A ₹1,000 Cr brand needs only 2.55% of the 2034 base market. The top 30M urban households drive 49.5% (₹9,360 Cr). Per-child spend is $6.86, about five times below China at the same GDP point.', why: 'Shows the prize is large and the share needed is small, with a conservative floor.' },
  { title: 'Market transformation: trade flip, BIS, landed cost', says: 'In six years India went from net toy buyer (−$168M deficit, FY19–20) to net seller (+$152M surplus, FY25–26). Indian BIS factories beat China on landed cost in 6 of 6 categories (−23% to −68%); China still supplies 99.2% of sound chips. 1,800+ Indian BIS plants versus none in China, the Dec 2025 lab-capex waiver, an 80% BIS fee cut for startups, GST cut from 12% to 5% on non-electric toys.', why: 'Explains why now: the cost and policy conditions favour Indian-made toys.' },
  { title: 'Consumer research: age bands and who buys', says: 'Ages 2–8 drive 58% of spend. Repeat is best at 5–8 (3–4×, play life 1–3 weeks, ₹499–999) and high at 2–5 (2–3×); 0–2 is low (1.1×). Primary survey n=38: 61% cite fast boredom, 50% quality, 26% re-buy. Buyers: gifters 35%, urban parents 30%, mass local 25%, schools 10%.', why: 'Identifies where repeat buying lives, so the product should be a used-up kit for ages 2–8.' },
  { title: 'Research deep dive: 10 streams, 74,009 ratings', says: 'Real buyer behaviour was audited, not just forecasts: 74,009 Amazon and FirstCry ratings, an n=38 parent survey, 268 live Zepto SKUs, 41 FirstCry origin traces, a 64-brand screen, 220+ sources. Findings: toys lose repeat to boredom; quick commerce is for gifting and refills, not paid CAC; Indian BIS plants can be rented; Kalakaram and FundooLabs spend ₹0 on Meta ads.', why: 'The evidence base: nothing is an invented interview or visit.' },
  { title: 'Quick commerce and unit economics', says: 'D2C repeat contribution is ₹368.4 on a ₹899 toy versus ₹8.4 on a paid first order (44× higher). Contribution by channel: Amazon ≤₹1,000 ₹234, offline ₹222, quick commerce ₹194. Of 268 Zepto SKUs, 93% are ≤₹1,000 at −45% average discount; 50% are impulse gifts under ₹300, 43% substitute Amazon trips.', why: 'Shows repeat orders, not quick-commerce reach, pay the bills.' },
  { title: 'Business model defensibility', says: 'A logo and BIS licence are not a moat. Audited gross margin versus paid ad spend: Kalakaram 76% and FundooLabs 69% with no ads, Smartivity 66%, Skillmatics 80% but 26% on ads, Urban Tots 37%. Back product and IP-led brands; be cautious on ad-heavy brands (Skillmatics ₹169 Cr ads, 1.75% EBITDA); auto-pass OEM traders.', why: 'The filter that separates brands from traders and explains who the leads are.' },
  { title: 'Brand screening: 64 firms, 5 out', says: 'The funnel: 64 firms screened, 17 raised under ₹2.5 Cr, 11 clean on MCA and model, 8 survived wood and QA cuts, 5 picks (2 leads and 3). Ranked on PLAY out of 20: Kalakaram 15, FundooLabs 14, STEMPlay 13*, CocoMoco 12*, Nesta 9. Above the ₹2.5 Cr cap: Smartivity (16/20), LiLLBUD and Wippi go to Opportunity Fund II.', why: 'Shows the picks come from a disciplined screen, not a hunch.' },
  { title: 'The slightly funded leads', says: 'Kalakaram: ₹5 Cr+ FY25, 75.6% gross margin, 80% offline, zero ads, 3–4× craft repeat; verify Hamleys debtor days under 60, audited P&L, BIS. FundooLabs: 3–4× refill repeat, 78% full MRP, #29 Amazon 1L glue refill, ₹234 CM2 on Amazon; pull audited P&L and cut slime 1–2★ under 10%.', why: 'The two companies Sauce would call first, each with the one thing to check.' },
  { title: 'Unfunded options #3, #4 and #5', says: 'STEMPlay Labs (13*): patent-pending Indian modular bricks, Funskool deal, 42% cheaper than China; test 6 months of sell-through. CocoMoco Kids (12*): 14-year brand, 600+ units a month on Amazon, ₹264 kits; test FY20 MCA and repeat. Nesta Toys (9): 35K+ orders but +378% debt and a stalled wood hero; swap for any unfunded startup scoring 12 or more.', why: 'Cheap options to track: each has one test left before a cheque.' },
  { title: 'Bench, contrast case and risks', says: 'Bench: Gubbachhi (13, ₹2.0 Cr raised, parked because the funded lane is full) and Clapstore (11, ₹4.4 Cr FY25 but 26% 1–2★ and −52% discounting). Contrast: Panda’s Box (12), ₹8.77 Cr but 12–15% repeat and Amazon clones. Seven sector risks: 0.84× LTV:CAC on one-off wood, 14–26% 1–2★ on glued electronics and slime, −30% clone pricing, −45% Zepto discounting, 83+ days AR, 28–32% quick-commerce take, no IP moat.', why: 'Shows what was left out and the risks that were tested, not hidden.' },
  { title: 'Decision, returns and 100-day gates', says: 'The call: write one ₹4–5 Cr Seed cheque at ≤₹80 Cr post into Kalakaram or FundooLabs once all five gates pass; track STEMPlay and CocoMoco; swap Nesta. Per winner at exit: 10.0× (₹1,500 Cr), 13.3× (₹2,000 Cr), 19.9× (₹3,000 Cr). 5.0% bought at ₹100 Cr dilutes to 3.3%. Gates: repeat ≥1.5×, offline cash under 60 days, entry ≤₹80 Cr, QA under 10% 1–2★, channel CM2 above 10%, each with a Plan B.', why: 'The investment decision and the conditions that must hold before money moves.' },
  { title: 'Thank you', says: 'Closing slide: built by Piyush Sisondia, Aditya and Sanjana for Mesa Business Strategy Lab × Sauce VC.', why: 'Sign-off; no new data.' },
];

export function ToysDeckExplained({ onOpenPage }: { onOpenPage: Open }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#111318]">The 13-slide deck, explained</h2>
          <p className="text-sm text-[#52525B]">Each slide as presented, with what it says and why it is there.</p>
        </div>
        <a href={DECK} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#D8D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#5F1138] hover:bg-[#F3F1EB]">Open the deck PDF ↗</a>
      </div>
      <div className="space-y-4">
        {SLIDES.map((sl, i) => (
          <article key={sl.title} className="grid gap-4 rounded-2xl border border-[#E5E2DC] bg-white p-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="rounded-lg overflow-hidden border border-[#EFECE6] bg-white self-start">
              <PdfPage url={DECK} n={i + 1} ratio="960 / 540" label={`Slide ${i + 1}: ${sl.title}`} />
            </div>
            <div>
              <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">Slide {i + 1} of 13</div>
              <h3 className="font-display text-base font-semibold text-[#111318]">{sl.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#14171A]">{sl.says}</p>
              <p className="mt-2 text-[12.5px] text-[#52525B]"><b>Why it is there:</b> {sl.why}</p>
              <button type="button" onClick={() => onOpenPage(i + 1, '13s')} className="mt-3 rounded bg-[#5F1138]/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#5F1138] hover:bg-[#5F1138] hover:text-white transition">Open in the viewer</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
