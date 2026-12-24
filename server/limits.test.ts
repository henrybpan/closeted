import { describe, expect, it } from 'vitest';
import { createGate, createRateLimit } from './limits.js';

describe('limits', () => {
  it('counts per key and lets go after the window', () => {
    let now = 0;
    const take = createRateLimit({ limit: 2, windowMs: 60_000, now: () => now });
    expect([take('a'), take('a'), take('b')]).toEqual([0, 0, 0]);
    now = 15_000;
    expect(take('a')).toBe(45);
    now = 60_000;
    expect(take('a')).toBe(0);
  });
  it('does not grow without end, and forgets the oldest first', () => {
    const take = createRateLimit({ limit: 1, windowMs: 60_000, maxKeys: 3, now: () => 0 });
    ['a', 'b', 'c', 'd'].forEach(take);
    expect(take('d')).toBeGreaterThan(0);
    expect(take('a')).toBe(0);
  });
  it('lets only so many through at once', async () => {
    const gate = createGate(1);
    let finish = () => {};
    const first = gate(() => new Promise<void>((r) => { finish = r; }));
    expect(first).not.toBeNull();
    expect(gate(async () => 1)).toBeNull();
    finish();
    await first;
    expect(await gate(async () => 2)).toBe(2);
    await expect(gate(async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(await gate(async () => 3)).toBe(3);
  });
});
