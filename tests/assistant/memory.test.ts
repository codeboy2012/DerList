import { describe, expect, it } from 'vitest';
import { MAX_MEMORY_FACTS, mergeFacts, parseMemoryFacts } from '@/lib/services/assistant-memory';

describe('assistant memory helpers', () => {
  it('parses a plain JSON facts payload', () => {
    expect(parseMemoryFacts('{"facts":["Prefers AMD GPUs","Budget is $1,500"]}')).toEqual([
      'Prefers AMD GPUs',
      'Budget is $1,500',
    ]);
  });

  it('tolerates fenced JSON and trims whitespace', () => {
    expect(parseMemoryFacts('```json\n{"facts":["  Uses   a 27-inch monitor  "]}\n```')).toEqual([
      'Uses a 27-inch monitor',
    ]);
  });

  it('returns nothing for malformed or oversized facts', () => {
    expect(parseMemoryFacts('not json')).toEqual([]);
    expect(parseMemoryFacts('{"facts":["ok"]}')).toEqual([]);
    expect(parseMemoryFacts(JSON.stringify({ facts: ['x'.repeat(500)] }))).toEqual([]);
  });

  it('deduplicates facts case-insensitively and keeps the newest ones', () => {
    const merged = mergeFacts(
      ['Prefers NVIDIA.', 'Budget is $1,500'],
      ['prefers nvidia', 'Wants a 27-inch monitor']
    );

    expect(merged).toEqual(['Prefers NVIDIA.', 'Budget is $1,500', 'Wants a 27-inch monitor']);
  });

  it('caps memory at the maximum number of facts', () => {
    const facts = Array.from({ length: MAX_MEMORY_FACTS + 5 }, (_, index) => `Fact ${index}`);
    const merged = mergeFacts([], facts);

    expect(merged).toHaveLength(MAX_MEMORY_FACTS);
    expect(merged[0]).toBe('Fact 5');
    expect(merged.at(-1)).toBe(`Fact ${MAX_MEMORY_FACTS + 4}`);
  });
});
