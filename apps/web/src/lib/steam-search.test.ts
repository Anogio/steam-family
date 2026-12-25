import type { SteamProfile } from '@steam-family/api-types';
import { expect, test } from 'vitest';
import { filterProfiles, isExactReference } from './steam-search';

const profile = (displayName: string): SteamProfile => ({
  steamId64: displayName,
  displayName,
  avatarUrl: null,
  profileUrl: null,
});

test('filters names whatever their case, and keeps everyone without a search', () => {
  const profiles = [profile('Gordon'), profile('Alyx'), profile('gorilla')];
  expect(filterProfiles(profiles, ' GOR ').map((p) => p.displayName)).toEqual([
    'Gordon',
    'gorilla',
  ]);
  expect(filterProfiles(profiles, '')).toHaveLength(3);
});

test.each([
  ['https://steamcommunity.com/id/robin/', true],
  ['steamcommunity.com/profiles/76561197960435530', true],
  [' 76561197960435530 ', true],
  ['https://steamcommunity.com/id/', false],
  ['7656119796', false],
  ['robin', false],
])('%j designates one account: %s', (text, expected) => {
  expect(isExactReference(text)).toBe(expected);
});
