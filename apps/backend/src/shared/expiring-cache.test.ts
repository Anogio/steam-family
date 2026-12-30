import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ExpiringCache } from './expiring-cache.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('forgets values after a while, counted from when they were last set', () => {
  const cache = new ExpiringCache<string, number>(1_000);
  cache.set('a', 1);
  cache.set('b', 2);
  vi.advanceTimersByTime(600);
  cache.set('a', 3);
  vi.advanceTimersByTime(600);
  expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([3, undefined, undefined]);
  cache.set('c', 4);
  vi.advanceTimersByTime(400);
  expect([cache.get('a'), cache.get('c')]).toEqual([undefined, 4]);
});
