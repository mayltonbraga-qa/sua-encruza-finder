// Pure helpers for ratings (no framework, no database): reusable in React Native.

export const COMMENT_MAX = 280;

export interface RatingRow {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export function summarize(rows: Array<{ rating: number }>): { count: number; average: number | null } {
  if (rows.length === 0) return { count: 0, average: null };
  const sum = rows.reduce((s, r) => s + r.rating, 0);
  return { count: rows.length, average: Math.round((sum / rows.length) * 10) / 10 };
}

/** Trim, normalise line breaks, cap the length. Empty text becomes null. */
export function cleanComment(text: string): string | null {
  const t = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, COMMENT_MAX).trim();
  return t.length ? t : null;
}

export function isValidStars(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 5;
}
