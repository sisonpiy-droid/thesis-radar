import { NextRequest, NextResponse } from 'next/server';
import { generateLlmSynthesis } from '@/lib/radar/llm';
import { withPolicy } from '@/lib/platform/routePolicy';

const SAUCE_TOYS_KNOWLEDGE_BASE = `
SAUCE VC — INDIA PHYSICAL TOYS 22-PAGE INVESTMENT THESIS (DECEMBER 2026 · US$1 = ₹92.55)

MANDATE & VERDICT (p.01–02):
- Conditional YES strictly inside Sauce Seed mandate: India-first physical consumer toy brand, entry <₹100 Cr post-money (target ₹40–80 Cr), cheque ₹4–5 Cr, prior funding ≤₹2.5 Cr, gross margin >55%, payback ≤12 months, path to ₹1,000 Cr in 6–8 years.
- Returns (p.01, p.21): At the ₹100 Cr mandate cap (₹5 Cr buys 5.0% -> 3.3% diluted), a ₹1,000 Cr brand returns 10.0× / 13.3× / 19.9× at 1.5× / 2× / 3× sales (₹50–100 Cr out; 17×–33× at ₹60 Cr entry). Portfolio caveat: 3.2× probability-weighted average across 5 bets at ₹100 Cr entry, 4.79× expected MOIC at ₹60 Cr entry (17.5× breakout), 9.6× at ₹40 Cr entry.
- KiwiCo Equity Cap (p.21): Keep total equity raised ≤₹100 Cr; finance Sep–Jan festive inventory spikes via bank CC/OD & TReDS debt (1.45% of revenue, 0% dilution) instead of ₹320 Cr VC equity.

MARKET & CONSUMERS (p.03–04, p.08, p.10):
- Market: ₹18,900 Cr (2026 conservative base) -> ₹39,150 Cr (2034 base, 9.53% CAGR; low ₹26,226 Cr, high ₹48,493 Cr). ₹1,000 Cr = 2.55% total share. Top 30M urban HHs = 49.5% spend (₹9,360 Cr); addressable net learning SAM = ₹1,363 Cr (2026) -> ₹5,074 Cr (2034). Spend/child = $6.86 vs <$35 in China.
- Age cohorts: 0–2y (9.5%, ₹1,790 Cr, 16.4% 1–2★ cliff), 2–5y (27.6%, ₹5,210 Cr, 7.0% 1–2★ cleanest), 5–8y (29.9%, ₹5,653 Cr, peak ₹764/kid, best 3–4× repeat on craft/STEM refills), 8–12y (33.1%, ₹6,247 Cr). Who buys: Gifters 35%, Urban Parents 30%, Mass Local 25%, Schools 10%.
- Primary Research: 74,009 live Amazon/FirstCry ratings (27 SKUs, 249 reviews) + n=38 urban parent survey (ages 0–5: 61% fast boredom, 50% quality concerns, 26% same-brand repeat, 47% prefer Made in India) + n=268 live Zepto shelf audit (93.3% ≤₹1,000, −45.1% avg discount, top-3 46.6%: Toyshine 21%, Hot Wheels 13%, Fablue 12%) + 41-SKU FirstCry OEM trace (85.4% India-made, FirstCry Home Brands = 58% India GMV).

POLICY, BIS & UNIT ECONOMICS (p.05–07, p.09):
- Trade flipped by $320M (−$168M FY20 deficit -> +$152.4M FY26 surplus; China finished toy imports −83% from $235M to $40M).
- BIS Moat vs Cost: 1,800+ licensed Indian plants vs 0 Chinese FMCS licences (41,106 toys seized in 2023 raids). Dec 2025 abolished ₹15–25L mandatory in-house labs; startup MMF cut −80% to ₹19,600/yr through May 2029; Jun 2026 S.O. 3417(E) restricts Scheme-II strictly to vetted Indian firms.
- China Parts Choke: China still supplies 99.2% ($35.3M, +50.6% YoY) of sound ICs/magnets/moulds; electric toys pay 18% GST vs 5% non-electric (−₹105/unit wedge).
- 6 of 6 Indian BIS factory cost wins vs China 1.98× landed (−23% to −68%): Blocks −68% (₹110 vs ₹339), Craft −62% (₹175 vs ₹458), Peg puzzle −56%, Plush −51%, STEM −42% (₹309 vs ₹528), Wood stacker −23%.
- Channel CM2 on ₹899 non-electric toy: D2C Repeat ₹368.4 (45% CM2, 44× paid #1), Amazon ≤₹1K ₹234.4 (0% referral fee), Modern/GT ₹221.5, Q-Comm ₹194.3 (28–32% take), D2C Paid #1 ₹8.4 (after ₹450 CAC). LTV:CAC: 0.84× (1 order) -> 2.52× (3 orders).

SHORTLIST — 3+2 SLATE (p.13–18):
- #1 Kalakaram (Slightly Funded Lead · PLAY 15/20 · ₹60L ST S3): ₹5 Cr+ FY25 (+38%, ₹10L PAT), 105+ depleting 5%-GST craft kits, 50-yr Sadar Bazaar craft supply chain, 80% offline (45% Hamleys, 35% GT), 75.6% GM, 0 Meta ads, 23.4% D2C OOS. Gate: Hamleys SOR & AR <60d, FY25 P&L, BIS CM/L.
- #2 FundooLabs (Slightly Funded Lead · PLAY 14/20 · ₹66L ST S4): Refill razor-and-blade (slime/science kits + ₹499 PVA glue refills), #29 Amazon 1L glue (4.3★), 78% D2C full MRP, 0 Meta ads, live Blinkit & Zepto, BIS 7300113797 & Blobbie TM. Gate: audited FY25–26 P&L & cut 23% slime cap leaks <10%.
- #3 STEMPlay Labs (Unfunded · PLAY 13* · ₹0 VC): Patent-pending Indian modular bricks (WonderBriks™), Veer Hanuman IP, national Funskool deal signed 26 Oct 2026. Gate: 0 Amazon reviews yet — track 6m Funskool sell-through.
- #4 CocoMoco Kids (Unfunded · PLAY 12* · ₹0 VC): 14-yr organic brand (BIS 8100108899), 600+/mo Amazon hero at ₹264 return-gift sets. Gate: latest MCA is FY20 — verify FY24–26 P&L & repeat.
- #5 Nesta Toys (Provisional Unfunded · PLAY 9/20 · ₹0 VC): 35K+ orders (+326% FY25), but +378% debt & ₹1,499 heirloom wood stalled (pivoting to ₹399 fidgets). Swap rule: replace immediately with any unfunded learning brand scoring ≥12/20.

WHY SPECIFIC BRANDS WERE NOT SELECTED / BENCHED / CONTRASTED (p.11–13, p.19):
- Smartivity (PLAY 16/20, ₹52.7 Cr FY25, 33% ROCE): Strongest operational peer, NOT selected for Sauce Seed strictly because it raised well above the ≤₹2.5 Cr cap & sits near/above the ₹100 Cr Seed valuation ceiling (fits Opportunities Fund II, not Seed). Also faces monsoon MDF fungus complaints.
- Skillmatics (₹659 Cr FY26): Excluded — over cap, 87% international (only ~₹86 Cr India), spends ₹169 Cr on ads (25.6% of sales, >COGS) yielding just 1.75% EBITDA.
- PlayShifu (~₹110 Cr FY25*): Excluded — over cap, burned $41–44M VC on phygital AR hardware with iPad compatibility churn (14% 1–2★), only 25% India.
- Shumee (₹9.6 Cr FY25, −20% EBITDA) & Ariro (₹4.8 Cr, −33% EBITDA): Excluded — heirloom wooden toy trap (1.0–1.2× repeat, 21% heavy freight, ₹1,499+ ceiling; stalled <₹10 Cr after 7–11 years).
- Flintobox (₹7.4 Cr FY25): Excluded — −90.7% collapse from ₹79 Cr peak; rigid monthly subscription churned out; founders exited.
- Urban Tots (₹124.8 Cr FY25) & Funskool (₹329 Cr FY26): Excluded — B2B OEM / 40-yr Hasbro JV with heavy plant capex (₹45 Cr), 54–63% COGS, 83 receivable days. Sauce backs consumer IP, not factories.
- Gubbachhi (PLAY 13/20, ₹2.0 Cr raised, 4.7★ Ramayana puzzle): Ranked Funded Bench #1 — clean cultural IP, parked only because Sauce's 2-slot Slightly Funded lane is filled by Kalakaram (15) & FundooLabs (14).
- Clapstore Toys (PLAY 11/20, ₹1 Cr ST S4, ₹4.4 Cr FY25): Ranked Funded Bench #2 — Spark Switch suffers 26% 1–2★ glued-battery switch failures, −52% D2C discounting, and caught cloning Panda's Box.
- Panda's Box (PLAY 12/20, ₹8.77 Cr FY25): Explicit Contrast Case — proved devotional toy demand, but ST S5 disclosed 12–15% repeat & −₹49L EBITDA as 18% GST sound-IC drag and Amazon clones (WonderBuddy 1K+/mo, Kidsmate ₹699) squeezed margin. Re-enter only >25% repeat.
- 6 Forensic MCA Disqualifications (p.13): Mirada Creatives (LLP arm of Strings Marketing ₹38 Cr Noida OEM), Zephyr Toymakers (43-yr family OEM, PAT −77%), Curious Cub (Sonalika Tractors family + 83% ≥₹1K furniture), Playbox India (100-yr BMJ Jaipuria Group + 93% ≥₹1K), Little Berry (active Delhi OEM), Indic Bricks (inactive).
- LiLLBUD (₹6 Cr raised), Wippi (₹11.1 Cr raised), Imagimake (Pidilite-backed): Walled off above ≤₹2.5 Cr Seed funding cap -> Opportunities Fund II.
- Toyshine / Generic Resellers: Auto-pass — 45%-off inflated MRP trading/white-label with zero IP moat.
- LeapFrog ($680M -> $72M VTech distress sale): Global cautionary case — closed kid hardware/tablets get destroyed by iPads/Fire tablets.
`;

interface LocalRule {
  keywords: string[];
  answer: string;
  citations: string[];
}

const DETERMINISTIC_QA: LocalRule[] = [
  {
    keywords: ['smartivity'],
    answer:
      "Smartivity is the gold-standard operational benchmark in India (₹52.7 Cr FY25, 13.1% EBITDA, 33.1% ROCE, PLAY 16/20), **not** a bad company — we excluded it strictly on **Sauce VC's Seed mandate**. It has already raised well past our ≤₹2.5 Cr prior-funding guardrail and sits near/above the ₹100 Cr Seed entry cap. It belongs in **Sauce Opportunities Fund II** (or as a reference comp), not a ₹4–5 Cr Seed first-cheque. (Also note: 8–12y Amazon reviews flag untreated MDF monsoon fungus.)",
    citations: ['22p Thesis p.11', '22p Thesis p.13', '22p Thesis p.10'],
  },
  {
    keywords: ['panda', 'mantra', 'devotional'],
    answer:
      "Panda's Box (₹8.77 Cr FY25) is our **explicit Contrast Case (PLAY 12/20)** rather than a lead pick for four verified reasons:\n1. **Low repeat:** Shark Tank S5 disclosed only **12–15% own-site D2C repeat** (one-off paid D2C yields 0.84× LTV:CAC).\n2. **Margin & EBITDA swing:** Swung from +₹55L to **−₹49L EBITDA** (FY26 YTD) with a 75% valuation haircut.\n3. **18% GST + China IC drag:** Sound-plush pays 18% GST (vs 5% non-electric) plus ₹142.8 Shenzhen audio IC cost, compressing trade GM to 36.6%.\n4. **Live clone swarm:** WonderBuddy (#1/#2, 1K+/mo), Kidsmate (₹699, −30% undercut at 4.8★), and even Clapstore cloned it on Amazon.\n**Re-entry bar:** Only reconsider if verified 24m repeat crosses **>25%** with registered IP.",
    citations: ['22p Thesis p.19', '22p Thesis p.07'],
  },
  {
    keywords: ['shumee', 'ariro', 'wood', 'wooden', 'heirloom'],
    answer:
      "Premium heirloom wooden brands (**Shumee ₹9.6 Cr FY25, −20% EBITDA; Ariro ₹4.8 Cr, −33% EBITDA**) failed to scale past ₹10 Cr after 7–11 years due to three structural traps:\n1. **Zero physical depletion:** Heirloom wood never wears out, locking 24-month repeat at **1.0–1.2×** (0.84–1.01× LTV:CAC).\n2. **Heavy freight drag:** Dense wood carries ~21% volumetric EasyShip freight (vs compact <500g craft/MDF kits).\n3. **Gifting ceiling:** Priced at ₹1,499+ above India's sub-₹1,000 gifting sweet spot (93% of live Zepto SKUs are ≤₹1,000). Even Nesta Toys hit this exact wall at ₹1,499 and had to pivot to ₹399 fidgets.",
    citations: ['22p Thesis p.11', '22p Thesis p.08', '22p Thesis p.18'],
  },
  {
    keywords: ['clapstore'],
    answer:
      "Clapstore Toys (₹1 Cr ST S4, ₹4.4 Cr FY25 at 18% EBITDA) sits at **Funded Bench #2 (PLAY 11/20)** — behind Kalakaram (15) and FundooLabs (14) — because:\n1. **Worst hardware defect cliff:** Our 74,009-rating audit caught **26% 1–2★ ratings (3.6★ avg)** on its Spark Switch due to dead switches and glued, non-replaceable batteries.\n2. **Heavy discounting:** Runs −51% to −52% D2C discounts.\n3. **Low IP originality:** Caught selling a Mantra Krishna clone (#5 on Amazon) competing directly with Panda's Box.",
    citations: ['22p Thesis p.10', '22p Thesis p.14', '22p Thesis p.19'],
  },
  {
    keywords: ['gubbachhi'],
    answer:
      "Gubbachhi (₹2.0 Cr raised, **PLAY 13/20**) is our **Funded Bench #1** — it passed our quality and IP checks (4.7★ Ramayana puzzle, zero quick-commerce presence = untapped alpha). It is parked on the bench **only because Sauce's 2-slot Slightly Funded lane is already filled** by higher-scoring **Kalakaram (15/20)** and **FundooLabs (14/20)**, both of which have stronger depleting-consumable repeat engines and zero Meta ad burn.",
    citations: ['22p Thesis p.13', '22p Thesis p.14'],
  },
  {
    keywords: ['skillmatics'],
    answer:
      "Skillmatics (₹659 Cr FY26 audited) was excluded on both **mandate stage** (late-stage growth, far beyond Sauce's <₹100 Cr Seed cap) and **domestic economics**: 87% of its revenue is abroad (only ~₹86 Cr in India), and it spent **₹169 Cr on ads (25.6% of revenue — ₹39 Cr more than COGS)** to earn just **1.75% EBITDA**.",
    citations: ['22p Thesis p.11'],
  },
  {
    keywords: ['mirada', 'zephyr', 'curious cub', 'playbox', 'little berry', 'oem', 'disqualif'],
    answer:
      "Our forensic MCA/RoC and FirstCry OEM trace disqualified **6 disguised OEMs & conglomerate arms** that pitch as startups:\n- **Mirada Creatives:** LLP arm (₹8.77 Cr charges) of Strings Marketing Pvt Ltd (3 Noida plants, ₹38.13 Cr FY24 OEM at 4.1% PAT).\n- **Zephyr Toymakers:** 43-year family OEM whose FY24 PAT fell −76.8% YoY.\n- **Curious Cub:** Linked via MCA to Sonalika Tractors promoter family; 82.6% of catalog is ₹3K–₹75K furniture.\n- **Playbox India:** Backed by 100-year BMJ Jaipuria Group; 92.7% ≥₹1,000.\n- **Little Berry** (active Delhi OEM) & **Indic Bricks** (inactive).",
    citations: ['22p Thesis p.13', '22p Thesis p.09'],
  },
  {
    keywords: ['kalakaram', 'fundoolabs', 'compare', 'lead', 'back', 'recommend'],
    answer:
      "**Primary Recommendation:** Write one **₹4–5 Cr Seed cheque at ≤₹80 Cr post-money** into **#1 Kalakaram (15/20)** or **#2 FundooLabs (14/20)** upon clearing Gates 01–05:\n- **Kalakaram (₹60L raised):** Profitable ₹5 Cr+ FY25 (+38%), 105+ depleting 5%-GST craft kits, 50-yr Sadar Bazaar supply chain, 80% offline (45% Hamleys), 75.6% GM, **0 Meta ads**. Week-1 gate: Hamleys SOR & debtor days <60d.\n- **FundooLabs (₹66L raised):** Razor-and-blade refill loop (#29 Amazon 1L PVA glue refill, 4.3★), 78% D2C full MRP, **0 Meta ads**, live Blinkit & Zepto, BIS 7300113797. Week-1 gate: audited FY25–26 P&L & fix 23% slime cap leaks <10%.",
    citations: ['22p Thesis p.01', '22p Thesis p.15–16', '22p Thesis p.22'],
  },
  {
    keywords: ['return', 'moic', '10x', '20x', '4.79', 'valuation', 'exit'],
    answer:
      "**Return Math Bridge (13-Slide Deck ↔ 22-Page Thesis):**\n- **Winner Return at ₹100 Cr Mandate Cap:** ₹5 Cr buys 5.0% → 3.3% diluted. At ₹1,000 Cr revenue and 1.5× / 2× / 3× sales, Sauce exits for **₹50–100 Cr (10.0× / 13.3× / 19.9×)**.\n- **Winner Return at ₹60 Cr Base Entry:** Jumps to **17×–33×** (17.5× base breakout at 1.75× sales under KiwiCo ≤₹100 Cr equity cap).\n- **Honest Portfolio Average:** Accounting for early Seed losses across 5 bets, portfolio MOIC averages **3.2× at ₹100 Cr**, **4.79× at ₹60 Cr**, and **9.6× at ₹40 Cr** with a gated second cheque.",
    citations: ['22p Thesis p.01', '22p Thesis p.21'],
  },
  {
    keywords: ['bis', 'qco', 'china', 'policy', 'tariff', 'gst'],
    answer:
      "**BIS is a lasting import moat with collapsing startup compliance cost:**\n- **Import Moat:** 1,800+ licensed Indian plants vs **0 Chinese FMCS licences**; China finished toy imports dropped **−83%** ($235M → $40M), flipping India to a **+$152.4M surplus**.\n- **Startup Cost Collapse:** Dec 2025 abolished ₹15–25L mandatory in-house labs; startup MMF cut **−80% to ₹19,600/yr** (to May 2029); Jun 2026 S.O. 3417(E) restricts Scheme-II strictly to vetted Indian firms.\n- **Watch-out:** China still supplies **99.2% ($35.3M)** of sound ICs/moulds, and electric toys pay **18% GST vs 5% non-electric** (−₹105/unit wedge).",
    citations: ['22p Thesis p.05', '22p Thesis p.06–07'],
  },
  {
    keywords: ['flintobox', 'playshifu', 'leapfrog', 'subscription', 'hardware', 'ai toy'],
    answer:
      "We strictly avoid **rigid monthly subscriptions** and **closed electronic/AI hardware**:\n- **Flintobox** crashed **−90.7%** (₹79 Cr → ₹7.4 Cr FY25) as rigid monthly boxes churned out.\n- **PlayShifu** burned **$41–44M VC** on phygital AR hardware with iPad compatibility churn (14% 1–2★).\n- **LeapFrog** collapsed from **$680M → $72M** (0.32× distressed sale to VTech) when $50 Fire tablets & iPads wiped out closed kid hardware.\n- **For any new AI/electronic toy brand outside the thesis [Mandate Reasoning]:** It fails Sauce's unit-economics filter unless it solves 18% GST + Shenzhen IC reliance + 17–26% hardware return rates + sub-₹1,000 gifting price ceiling.",
    citations: ['22p Thesis p.11–12', 'Mandate Reasoning'],
  },
];

function deterministicAnswer(question: string): { answer: string; citations: string[]; sourceMode: string } {
  const q = question.toLowerCase();
  const matched = DETERMINISTIC_QA.filter((r) => r.keywords.some((k) => q.includes(k)));
  if (matched.length > 0) {
    const top = matched[0];
    return { answer: top.answer, citations: top.citations, sourceMode: 'thesis-knowledge-engine' };
  }

  // Reasoning for any brand or question NOT explicitly in the 22-page thesis!
  const asksWhyNot = /why (didn't|didnt|not|haven't|havent|skip|pass|reject|exclude)/i.test(question);
  if (asksWhyNot) {
    return {
      answer:
        "**[Mandate Reasoning — Beyond 22p Thesis]** If a toy brand wasn't selected into our final 3+2 slate out of 64 Indian brands screened, it triggered one of Sauce VC's five hard exclusion gates:\n1. **Funding / Valuation Cap (>₹2.5 Cr raised or >₹100 Cr val):** Moves to Opportunities Fund II (e.g., Smartivity, LiLLBUD, Wippi, Imagimake, Skillmatics, PlayShifu).\n2. **Forensic OEM / Conglomerate Arm:** Factory/trading entity rather than a consumer IP startup (e.g., Mirada/Strings, Zephyr, Curious Cub/Sonalika, Playbox/Jaipuria).\n3. **Heirloom Wood / One-Off Durable Trap:** 1.0–1.2× repeat (0.84× LTV:CAC) & >₹1,000 price ceiling (e.g., Shumee, Ariro).\n4. **18%-GST Glued Electronics / Hardware Defect Cliff:** 14–26% 1–2★ ratings & China IC reliance (e.g., Clapstore Spark, Panda's Box, PlayShifu).\n5. **Generic Reseller / 45%-Off Discounting:** Zero proprietary IP moat (e.g., Toyshine).\n\nTell me the brand's approximate funding raised, product format, price point, and repeat model, and I'll score it live on our 20-point PLAY rubric.",
      citations: ['22p Thesis p.13', '22p Thesis p.20', 'Mandate Reasoning'],
      sourceMode: 'thesis-knowledge-engine',
    };
  }

  return {
    answer:
      "**[22p Thesis Summary & Mandate Lens]** Our December 2026 India Toys thesis backs **learning-led, depleting, sub-₹1,000 physical toys** made in India (5% GST, 67–76% GM, 3–4× repeat = 2.52× LTV:CAC). Top leads: **#1 Kalakaram (15/20, ₹60L)** and **#2 FundooLabs (14/20, ₹66L)**; unfunded options: **STEMPlay (13*)**, **CocoMoco (12*)**, provisional **Nesta (9/20, swap ≥12/20)**.\n\nTry asking about a specific brand (e.g. *'Why didn't we pick Smartivity or Panda's Box?'*), BIS economics, return math (`10–20×` vs `4.79×`), or test any brand outside the thesis against Sauce's 5 auto-pass gates.",
    citations: ['22p Thesis p.01–22'],
    sourceMode: 'thesis-knowledge-engine',
  };
}

async function handlePOST(req: NextRequest) {
  let body: {
    question?: string;
    industry?: string;
    sectorContext?: string;
    history?: Array<{ role: string; content: string }>;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const question = String(body.question ?? '').trim();
  if (!question) {
    return NextResponse.json({ error: 'Please enter a question.' }, { status: 400 });
  }

  const industry = String(body.industry ?? "Kids' play and toys").trim();
  const isToys = /toy/i.test(industry);
  const sectorContext = String(body.sectorContext ?? '').trim();

  const recentHistory = (body.history ?? [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Partner' : 'Analyst'}: ${m.content}`)
    .join('\n');

  const prompt = isToys
    ? [
        'You are the Sauce VC India Physical Toys Investment Research Copilot.',
        'Answer the partner/investor question crisply, directly, and analytically in 3–6 short bullets or 1–2 concise paragraphs.',
        'RULES:',
        '1. If the answer is in the 22-page Thesis Knowledge Base below, use exact verified numbers and cite the page (e.g. [22p p.11]). Never invent or alter thesis numbers.',
        '2. If the question asks about a brand, scenario, or topic NOT explicitly in the 22-page thesis (e.g., why another brand was not picked, or evaluating a brand outside the 64-brand screen), explicitly label that part [Mandate Reasoning — Beyond Thesis] and reason rigorously using Sauce VC Seed mandate (<₹100 Cr val, ₹4–5 Cr cheque, ≤₹2.5 Cr raised, >55% GM, India-first owned IP, sub-₹1K repeat, 5% non-electric GST) and the PLAY framework.',
        '3. Never use AI filler ("Great question", "delve", "tapestry"). Write like a sharp VC partner.',
        '',
        '--- 22-PAGE THESIS KNOWLEDGE BASE ---',
        SAUCE_TOYS_KNOWLEDGE_BASE,
        recentHistory ? `\n--- RECENT CONVERSATION ---\n${recentHistory}` : '',
        `\nPartner Question: ${question}`,
        'Analyst Answer:',
      ].join('\n')
    : [
        `You are the Sauce VC Investment Research Copilot evaluating the "${industry}" sector in India.`,
        'Answer crisply and analytically in 3–6 bullets or 1–2 short paragraphs.',
        'RULES:',
        '1. Ground your answer in the Generated Sector Thesis Context below whenever available; cite exact numbers and company names from it.',
        '2. For brands, risks, or strategic questions NOT in the generated thesis, explicitly label [Mandate Reasoning — Beyond Thesis] and evaluate through Sauce VC Seed mandate: India-first consumer brand, entry <₹100 Cr post-money, cheque ₹4–5 Cr, prior funding ≤₹2.5 Cr, gross margin >55%, payback ≤12 months, owned IP/brand over factory OEM or generic trading, path to ₹1,000 Cr in 6–8 years.',
        '3. Never invent financials; be direct and honest about diligence gates.',
        '',
        sectorContext ? `--- GENERATED ${industry.toUpperCase()} THESIS CONTEXT ---\n${sectorContext}` : `No generated thesis yet for ${industry}; reason from Sauce VC Seed mandate first principles.`,
        recentHistory ? `\n--- RECENT CONVERSATION ---\n${recentHistory}` : '',
        `\nPartner Question: ${question}`,
        'Analyst Answer:',
      ].join('\n');

  try {
    const llm = await generateLlmSynthesis(undefined, prompt, 12000);
    if (llm.ok && llm.text && llm.text.trim().length > 20) {
      const pageMatches = isToys ? Array.from(new Set(llm.text.match(/p\.\d+(?:–\d+)?/g) ?? [])).slice(0, 4) : [];
      return NextResponse.json({
        answer: llm.text.trim(),
        citations:
          pageMatches.length > 0
            ? pageMatches.map((p) => `22p Thesis ${p}`)
            : isToys
              ? ['22p Thesis + Mandate Reasoning']
              : [`${industry} Sector Thesis`, 'Sauce Seed Mandate'],
        sourceMode: 'live-llm',
        model: llm.providerUsed,
      });
    }
  } catch {
    // Fall through cleanly to deterministic reasoning engine
  }

  if (!isToys) {
    return NextResponse.json({
      answer: `**[${industry} · Sauce Mandate Reasoning]** Every brand in ${industry} is filtered through Sauce VC's five hard Seed gates:\n1. **Entry & Funding Cap:** Must fit <₹100 Cr post-money entry (₹4–5 Cr cheque; ≤₹2.5 Cr prior raised for Seed first-call).\n2. **Margin & Payback:** >55% brand gross margin and ≤12-month contribution payback — rejecting generic resellers & heavy discounting.\n3. **Owned IP over Factories:** Back consumer brand & repeat mechanics, never heavy-CapEx B2B OEMs.\n4. **India-First Scale:** Clear path to ₹1,000 Cr in 6–8 years via high-frequency repeat or format expansion.\n\n${sectorContext ? 'Ask about any specific company, risk, or return scenario from the generated report above — or name an outside brand to test against these gates.' : `Generate the ${industry} thesis first to populate company-level filings, then ask me to compare or stress-test any brand.`}`,
      citations: [`${industry} Report`, 'Sauce Seed Mandate'],
      sourceMode: 'mandate-reasoning-engine',
    });
  }

  return NextResponse.json(deterministicAnswer(question));
}

export const POST = withPolicy('POST /api/sauce/chat', 'public', handlePOST);
