export type Bag = { v: 1; n: number; order: number[]; cursor: number };

const KEY = "thisisummam-bag-v1";

export function shuffleIds(count: number, avoidFirst?: number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = order[index];
    order[index] = order[swap] ?? current;
    order[swap] = current;
  }
  if (avoidFirst != null && count > 1 && order[0] === avoidFirst) {
    const swap = 1 + Math.floor(Math.random() * (count - 1));
    const first = order[0] ?? 0;
    order[0] = order[swap] ?? first;
    order[swap] = first;
  }
  return order;
}

export function isValidBag(value: unknown, count: number): value is Bag {
  if (!value || typeof value !== "object") return false;
  const bag = value as Partial<Bag>;
  if (bag.v !== 1 || bag.n !== count || !Array.isArray(bag.order) || bag.order.length !== count) {
    return false;
  }
  if (!Number.isInteger(bag.cursor) || bag.cursor < 0 || bag.cursor > count) return false;
  const seen = new Uint8Array(count);
  for (const id of bag.order) {
    if (!Number.isInteger(id) || id < 0 || id >= count || seen[id]) return false;
    seen[id] = 1;
  }
  return true;
}

export function loadBag(count: number): Bag {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidBag(parsed, count)) return parsed;
    }
  } catch {
    // A broken saved cycle should start clean rather than repeat quotes.
  }
  const bag: Bag = { v: 1, n: count, order: shuffleIds(count), cursor: 0 };
  localStorage.setItem(KEY, JSON.stringify(bag));
  return bag;
}

export function takeNext(bag: Bag): { bag: Bag; id: number } {
  let next = bag;
  if (next.cursor >= next.order.length) {
    const previous = next.order[next.order.length - 1];
    next = { ...next, order: shuffleIds(next.n, previous), cursor: 0 };
  }
  const id = next.order[next.cursor] ?? 0;
  const updated: Bag = { ...next, cursor: next.cursor + 1 };
  localStorage.setItem(KEY, JSON.stringify(updated));
  return { bag: updated, id };
}
