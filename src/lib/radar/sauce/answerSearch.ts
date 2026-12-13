// Tiny deterministic search over an answer index. No model call: the same question always finds the same entry.
export interface Searchable {
  id: string;
  q: string;
  tags: string[];
  answer: string;
  why: string;
  research: string;
  math?: string[];
}

const STOP = new Set('a an and are as at be by can did do does for from has have how i in is it its of on or our so than that the their there this to was we were what when where which who why will with you your why’s should would about vs'.split(' '));

const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, (m, _x, off) => (off >= 3 ? '' : m));

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9.₹%×]+/g, ' ')
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

export function searchAnswers<T extends Searchable>(entries: T[], query: string, limit = 3): Array<{ entry: T; score: number }> {
  const qt = tokens(query);
  if (!qt.length) return [];
  const lowered = query.toLowerCase().replace(/[’']/g, '');
  const scored = entries.map((entry) => {
    const qSet = new Set(tokens(entry.q));
    const tagSet = new Set(entry.tags.flatMap(tokens));
    const bodySet = new Set(tokens([entry.answer, entry.why, entry.research, ...(entry.math ?? [])].join(' ')));
    let score = 0;
    for (const t of qt) {
      if (tagSet.has(t)) score += 4;
      if (qSet.has(t)) score += 3;
      if (bodySet.has(t)) score += 1;
    }
    // a whole tag phrase appearing in the question ("100 cr", "play framework") is a strong signal
    for (const tag of entry.tags) if (tag.includes(' ') && lowered.includes(tag.toLowerCase())) score += 6;
    return { entry, score };
  });
  const best = Math.max(0, ...scored.map((s) => s.score));
  // keep results that are close to the best one, and above a floor so unrelated questions return nothing
  return scored
    .filter((s) => s.score >= 4 && s.score >= best * 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
