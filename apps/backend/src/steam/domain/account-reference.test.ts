import { expect, test } from 'vitest';
import { parseAccountReference } from './account-reference.ts';

const ID = '76561197960435530';

test.each([
  ID,
  `  ${ID}\n`,
  `https://steamcommunity.com/profiles/${ID}`,
  `https://steamcommunity.com/profiles/${ID}/games/?tab=all`,
  `http://www.steamcommunity.com/profiles/${ID}/`,
  `steamcommunity.com/profiles/${ID}?l=french`,
])('reads a SteamID64 from %j', (text) => {
  expect(parseAccountReference(text)).toEqual({ kind: 'steam_id', steamId64: ID });
});

test.each([
  'robin-walker_1',
  'https://steamcommunity.com/id/robin-walker_1',
  'https://steamcommunity.com/id/robin-walker_1/friends/',
])('reads a custom URL name from %j', (text) => {
  expect(parseAccountReference(text)).toEqual({ kind: 'custom_url', name: 'robin-walker_1' });
});

test.each([
  ['nothing', ''],
  ['a display name with spaces', 'Robin Walker'],
  ['17 digits that are no individual account', '10000000000000000'],
  ['a link to an invalid SteamID64', 'https://steamcommunity.com/profiles/123'],
  ['a link to a group', 'https://steamcommunity.com/groups/valve'],
  ['a link to another site', `https://steamcommunity.com.evil.example/profiles/${ID}`],
  ['a link that only mentions Steam', `https://evil.example/steamcommunity.com/profiles/${ID}`],
  ['a custom URL name with escapes', 'https://steamcommunity.com/id/a%26key%3Db'],
])('rejects %s', (_label, text) => {
  expect(parseAccountReference(text)).toBeUndefined();
});
