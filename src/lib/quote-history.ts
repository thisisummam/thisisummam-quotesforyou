export type QuoteHistoryEntry = {
  id: number;
  ts: number;
};

const KEY = "thisisummam-history-v1";
const MAX_ENTRIES = 200;

export function loadQuoteHistory(maxId: number): QuoteHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    const clean: QuoteHistoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Partial<QuoteHistoryEntry>;
      if (
        typeof entry.id === "number" &&
        Number.isInteger(entry.id) &&
        entry.id >= 0 &&
        entry.id < maxId &&
        typeof entry.ts === "number" &&
        Number.isFinite(entry.ts) &&
        !seen.has(entry.id)
      ) {
        seen.add(entry.id);
        clean.push({ id: entry.id, ts: entry.ts });
      }
      if (clean.length >= MAX_ENTRIES) break;
    }
    return clean;
  } catch {
    return [];
  }
}

export function saveQuoteHistory(entries: QuoteHistoryEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // Ignore storage quota errors
  }
}

export function addQuoteHistory(
  entries: QuoteHistoryEntry[],
  id: number,
): QuoteHistoryEntry[] {
  const next: QuoteHistoryEntry[] = [
    { id, ts: Date.now() },
    ...entries.filter((entry) => entry.id !== id),
  ].slice(0, MAX_ENTRIES);
  saveQuoteHistory(next);
  return next;
}

export function removeQuoteHistory(
  entries: QuoteHistoryEntry[],
  id: number,
): QuoteHistoryEntry[] {
  const next = entries.filter((entry) => entry.id !== id);
  saveQuoteHistory(next);
  return next;
}

export function clearQuoteHistory(): QuoteHistoryEntry[] {
  saveQuoteHistory([]);
  return [];
}
