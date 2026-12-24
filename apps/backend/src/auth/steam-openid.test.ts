import { describe, expect, test } from 'vitest';
import { SteamOpenId } from './steam-openid.ts';

const RETURN_TO = 'https://app.example/api/auth/steam/callback?state=abc';
const ID = '76561197960435530';

class OfflineSteamOpenId extends SteamOpenId {
  sent: URLSearchParams | undefined;
  constructor(private readonly confirms = true) {
    super();
  }
  protected override async isConfirmedBySteam(body: URLSearchParams): Promise<boolean> {
    this.sent = body;
    return this.confirms;
  }
}

function assertion(overrides: Record<string, string> = {}): URLSearchParams {
  return new URLSearchParams({
    state: 'abc',
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': 'https://steamcommunity.com/openid/login',
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.return_to': RETURN_TO,
    'openid.response_nonce': `${new Date().toISOString().slice(0, 19)}Zunique`,
    'openid.assoc_handle': '1234567890',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'c2ln',
    ...overrides,
  });
}

test('returns the SteamID64 that Steam confirmed', async () => {
  const openId = new OfflineSteamOpenId();
  expect(await openId.verify(assertion(), RETURN_TO)).toBe(ID);
  expect(openId.sent?.get('openid.mode')).toBe('check_authentication');
  expect(openId.sent?.get('openid.sig')).toBe('c2ln');
  expect(openId.sent?.has('state')).toBe(false);
});

test('rejects an identity that Steam does not confirm', async () => {
  await expect(new OfflineSteamOpenId(false).verify(assertion(), RETURN_TO)).rejects.toThrow(
    'did not confirm',
  );
});

describe('rejects before asking Steam', () => {
  const otherId = 'https://steamcommunity.com/openid/id/76561197960435531';
  test.each<[string, Record<string, string>]>([
    ['another provider', { 'openid.op_endpoint': 'https://evil.example/openid' }],
    ['another return URL', { 'openid.return_to': 'https://evil.example/' }],
    ['another mode', { 'openid.mode': 'setup_needed' }],
    [
      'an identity on another host',
      {
        'openid.claimed_id': `https://steamcommunity.com.evil.example/openid/id/${ID}`,
        'openid.identity': `https://steamcommunity.com.evil.example/openid/id/${ID}`,
      },
    ],
    ['a claimed ID that differs from the identity', { 'openid.claimed_id': otherId }],
    ['an unsigned claimed ID', { 'openid.signed': 'op_endpoint,identity,return_to' }],
    ['an expired nonce', { 'openid.response_nonce': '2020-01-01T00:00:00Zunique' }],
    ['a malformed nonce', { 'openid.response_nonce': 'unique' }],
  ])('%s', async (_label, overrides) => {
    const openId = new OfflineSteamOpenId();
    await expect(openId.verify(assertion(overrides), RETURN_TO)).rejects.toThrow();
    expect(openId.sent).toBeUndefined();
  });

  test('repeated parameters', async () => {
    const query = assertion();
    query.append('openid.claimed_id', otherId);
    const openId = new OfflineSteamOpenId();
    await expect(openId.verify(query, RETURN_TO)).rejects.toThrow('Repeated');
  });
});
