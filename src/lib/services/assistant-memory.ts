/**
 * Pure helpers for the assistant's opt-in memory.
 * Kept separate from the service so they can be tested without a database.
 */

export const MAX_MEMORY_FACTS = 30;
export const MEMORY_FACT_MAX_LENGTH = 220;

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

export function factKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, '');
}

/** Parse the JSON array an extraction call returns, tolerating code fences. */
export function parseMemoryFacts(content: string): string[] {
  let text = content.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }

  try {
    const parsed = JSON.parse(text) as { facts?: unknown };
    if (!Array.isArray(parsed.facts)) return [];
    return parsed.facts
      .filter((fact): fact is string => typeof fact === 'string')
      .map((fact) => fact.trim().replace(/\s+/g, ' '))
      .filter((fact) => fact.length > 2 && fact.length <= MEMORY_FACT_MAX_LENGTH);
  } catch {
    return [];
  }
}

/** Merge new facts into the existing list, deduplicating and keeping the newest 30. */
export function mergeFacts(existing: string[], facts: string[]): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();

  for (const fact of [...existing, ...facts]) {
    const cleaned = fact.trim().replace(/\s+/g, ' ');
    const key = factKey(cleaned);
    if (cleaned.length < 3 || key.length === 0 || seen.has(key)) continue;
    seen.add(key);
    merged.push(truncate(cleaned, MEMORY_FACT_MAX_LENGTH));
  }

  return merged.slice(-MAX_MEMORY_FACTS);
}
