import { expect, test } from 'vitest';
import { parseDepots } from './steam-client-content.gateway.ts';

test('parseDepots reads what Steam says about each depot', () => {
  const depots = {
    10: {
      config: { oslist: 'windows,linux', osarch: '64', language: 'english' },
      manifests: { public: { gid: '1', size: '45817288648', download: '0' } },
    },
    11: { depotfromapp: '228980', sharedinstall: '1' },
    12: { dlcappid: '99', config: { oslist: '', language: '' } },
    branches: { public: { buildid: '1' } },
    baselanguages: 'english',
  };
  expect(parseDepots({ depots })).toEqual([
    {
      id: 10,
      size: 45_817_288_648,
      systems: ['windows', 'linux'],
      language: 'english',
      architecture: '64',
      sourceAppid: null,
      isExtra: false,
    },
    expect.objectContaining({ id: 11, size: null, sourceAppid: 228980, isExtra: false }),
    expect.objectContaining({ id: 12, systems: [], language: null, isExtra: true }),
  ]);
  expect(parseDepots({ common: {} })).toEqual([]);
  expect(parseDepots(undefined)).toEqual([]);
});
