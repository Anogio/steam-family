import { expect, test } from 'vitest';
import { isSteamId64 } from './steam-id.ts';

test.each(['76561197960265729', '76561197960435530', '76561202255233023'])('accepts %s', (id) => {
  expect(isSteamId64(id)).toBe(true);
});

test.each([
  ['empty', ''],
  ['a vanity name', 'robinwalker'],
  ['16 digits', '7656119796043553'],
  ['18 digits', '765611979604355300'],
  ['account number zero', '76561197960265728'],
  ['a group ID', '103582791429521412'],
  ['17 digits outside the individual range', '10000000000000000'],
  ['just above the individual range', '76561202255233024'],
  ['surrounding whitespace', ' 76561197960435530'],
  ['a trailing newline', '76561197960435530\n'],
])('rejects %s', (_label, id) => {
  expect(isSteamId64(id)).toBe(false);
});
