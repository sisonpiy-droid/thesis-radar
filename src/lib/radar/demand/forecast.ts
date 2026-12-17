// Market size and forecast for a research run, using only figures a source states. Nothing is modelled or guessed:
// a projection exists only when a sourced current size and a sourced growth rate both exist, and the inputs are shown.
import type { SectorBrief, SegmentFigure } from '../sectorBrief';

export interface MarketRow {
  segment: string; unit: string; size: number; growthPct: number | null; growthN: number; disagree: boolean;
  /** compounded from the sourced size and sourced growth; null when either is missing */
  in3y: number | null; in5y: number | null;
  /** forecasts a source states outright (with the year it gives) */
  stated: Array<Pick<SegmentFigure, 'value' | 'unit' | 'year' | 'sourceId' | 'quote'>>;
}

export function marketRows(b: SectorBrief): MarketRow[] {
  const rows: MarketRow[] = [];
  for (const s of b.segments) {
    const inr = s.sizeInrCr != null; const size = inr ? s.sizeInrCr : s.sizeUsdM;
    if (size == null) continue;
    const g = s.growthPct;
    const proj = (y: number) => (g != null && s.growthN >= 1 ? Math.round(size * Math.pow(1 + g / 100, y) * 10) / 10 : null);
    rows.push({
      segment: s.name, unit: inr ? 'INR crore' : 'USD million', size, growthPct: g, growthN: s.growthN, disagree: s.sourcesDisagree,
      in3y: proj(3), in5y: proj(5),
      stated: s.figures.filter((f) => f.basis === 'forecast' && f.year).slice(0, 3).map((f) => ({ value: f.value, unit: f.unit, year: f.year, sourceId: f.sourceId, quote: f.quote })),
    });
  }
  return rows.sort((a, b) => b.size - a.size).slice(0, 8);
}
