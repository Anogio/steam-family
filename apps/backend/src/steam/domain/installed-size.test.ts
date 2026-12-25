import { expect, test } from 'vitest';
import { type Depot, installedSize, REDISTRIBUTABLES_APPID } from './installed-size.ts';

const depot = (id: number, size: number | null, details: Partial<Depot> = {}): Depot => ({
  id,
  size,
  systems: [],
  language: null,
  architecture: null,
  sourceAppid: null,
  isExtra: false,
  ...details,
});
const purchased = (...ids: number[]) => new Set(ids);

test('adds up what Windows installs in English', () => {
  const depots = [
    depot(1, 1_000),
    depot(2, 100, { systems: ['windows', 'linux'] }),
    depot(3, 500, { systems: ['macos'] }),
    depot(4, 10, { language: 'english' }),
    depot(5, 10, { language: 'french' }),
    depot(6, 300, { isExtra: true }),
    depot(7, null, { sourceAppid: REDISTRIBUTABLES_APPID }),
  ];
  expect(installedSize(depots, purchased())).toBe(1_110);
});

test('leaves out the 32-bit files when there are 64-bit ones', () => {
  const x86 = depot(1, 400, { architecture: '32' });
  const x64 = depot(2, 500, { architecture: '64' });
  expect(installedSize([x86, x64], purchased())).toBe(500);
  expect(installedSize([x86], purchased())).toBe(400);
});

test('only counts what the purchase includes', () => {
  const depots = [depot(1, 1_000), depot(2, 1_000), depot(3, 50)];
  expect(installedSize(depots, purchased(1, 3))).toBe(1_050);
});

test('is unknown when depots may be variants of each other', () => {
  expect(installedSize([depot(1, 1_000), depot(2, 990)], purchased())).toBeNull();
  expect(installedSize([depot(1, 1_000), depot(2, 990)], purchased(1, 2))).toBe(1_990);
  // Too small to matter.
  expect(installedSize([depot(1, 1_000), depot(2, 5), depot(3, 5)], purchased())).toBe(1_010);
});

test('is unknown without sizes, or when borrowed files have none', () => {
  expect(installedSize([], purchased())).toBeNull();
  expect(installedSize([depot(1, null)], purchased(1))).toBeNull();
  expect(installedSize([depot(1, 5), depot(2, null, { sourceAppid: 9 })], purchased())).toBeNull();
  expect(installedSize([depot(1, 5), depot(2, 7, { sourceAppid: 9 })], purchased())).toBe(12);
});
