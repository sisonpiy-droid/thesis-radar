# Product & UI/UX Engineering Standards

## 1. Visual Identity & Anti-Slop Doctrine
- **Surface Posture:** Institutional Research Terminal (`Command / Inspect` + `Monitor`), NOT a marketing landing page.
- **Palette (Archival Institutional Light):**
  - Canvas: `#FFFFFF` / `#F8FAFC` (subtle archival paper contrast)
  - Primary Ink: `#0F172A` | Secondary Ink: `#334155` | Muted Ink: `#64748B`
  - Hairline Borders: `#E2E8F0` (1px crisp structure, never heavy drop-shadows)
  - Primary Accent: Institutional Cobalt `#1D4ED8` (one disciplined accent)
  - Semantic Signals ONLY: Verified/Positive `#0F766E`, Caution/Assumption `#B45309`, Risk/Exclusion `#B91C1C`
- **Typography:**
  - Editorial display headings (`Newsreader` / `Instrument Serif` via Google Fonts `<link>`, NEVER Next.js `next/font/google` weight arrays that break Vercel Linux)
  - Clean sans UI (`Inter` / `IBM Plex Sans`), Tabular monospace (`JetBrains Mono` / `IBM Plex Mono`, `tabular-nums`) for all financial figures, ratios, multiples, and scores.
- **Banned Patterns:**
  - Zero glowing purple/indigo gradients, zero glassmorphism blobs, zero sparkle (`Sparkles`) AI icons on navigation/copilot controls, zero centered 3-card marketing grids on workspace screens, zero decorative left accent stripes, zero fake placeholder KPI numbers.

## 2. Competitive Benchmarks Studied & Differentiators Built
- **PitchBook / Tracxn / Dealroom:** Structured multi-gate funnel, entity-resolved living company profiles, clean tables, comparable exit multiples — *our differentiator*: zero fabricated data, strict separation of **Investment Attractiveness vs. Data Confidence** so stealth startups aren't unfairly penalized.
- **AlphaSense / Perplexity:** Inline traceable citations, source credibility tiers, section-level follow-up Q&A and targeted regeneration — *our differentiator*: 9-tier epistemic provenance badges (`Verified Fact` vs `Estimate` vs `Assumption` vs `Opinion`) + deterministic TypeScript financial models.
- **Linear / Stripe / Bloomberg:** Keyboard-first command palette (`Cmd+K`), calm progressive disclosure, crisp hairline tables, zero scroll jumps, sub-second tab switching, transparent progress indicators for long-running research jobs.

## 3. End-to-End VC Workflow Continuity
Every screen connects seamlessly with preserved context:
`Fund DNA Mandate` → `Industry Question` → `7-Stage Research Pipeline (with Devil's Advocate)` → `Partner Brief & Full Thesis Reader (with Interactive Charts)` → `Startup Discovery & Screening Funnel` → `Explainable Scoring & Manual Overrides` → `Due Diligence VOI Questions` → `IC Prep Pack & MeridianVC Handoff`.

## 4. Accessibility & Responsive Standards
- Desktop (`1440×900`) and Mobile (`390×844`): zero horizontal overflow (`scrollWidth <= innerWidth`), >= 44px touch targets on mobile, `prefers-reduced-motion` respected on all GSAP/CSS transitions, semantic headings and ARIA labels on all charts and controls.
