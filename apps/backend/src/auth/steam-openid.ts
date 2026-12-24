import { Injectable } from '@nestjs/common';
import { isSteamId64 } from '../steam/domain/steam-id.ts';

const PROVIDER_URL = 'https://steamcommunity.com/openid/login';
const OPENID_NS = 'http://specs.openid.net/auth/2.0';
const IDENTIFIER_SELECT = 'http://specs.openid.net/auth/2.0/identifier_select';
const CLAIMED_ID = /^https:\/\/steamcommunity\.com\/openid\/id\/([0-9]{17})$/;
const REQUIRED_SIGNED_FIELDS = [
  'op_endpoint',
  'claimed_id',
  'identity',
  'return_to',
  'response_nonce',
  'assoc_handle',
];
const NONCE_MAX_AGE_MS = 5 * 60 * 1000;
const VERIFY_TIMEOUT_MS = 10_000;

export class OpenIdError extends Error {
  override readonly name = 'OpenIdError';
}

/** Steam OpenID 2.0 in stateless mode: Steam itself confirms every signature. */
@Injectable()
export class SteamOpenId {
  buildLoginUrl(returnTo: string, realm: string): string {
    const params = new URLSearchParams({
      'openid.ns': OPENID_NS,
      'openid.mode': 'checkid_setup',
      'openid.return_to': returnTo,
      'openid.realm': realm,
      'openid.identity': IDENTIFIER_SELECT,
      'openid.claimed_id': IDENTIFIER_SELECT,
    });
    return `${PROVIDER_URL}?${params}`;
  }

  /** Returns the proven SteamID64, or throws. Nothing in `query` is trusted until Steam confirms it. */
  async verify(query: URLSearchParams, expectedReturnTo: string): Promise<string> {
    const steamId64 = this.checkAssertion(query, expectedReturnTo);

    const body = new URLSearchParams([...query].filter(([key]) => key.startsWith('openid.')));
    body.set('openid.mode', 'check_authentication');
    if (!(await this.isConfirmedBySteam(body))) {
      throw new OpenIdError('Steam did not confirm the login');
    }
    return steamId64;
  }

  /** Separate from `verify` so that tests can replace the network call alone. */
  protected async isConfirmedBySteam(body: URLSearchParams): Promise<boolean> {
    const response = await fetch(PROVIDER_URL, {
      method: 'POST',
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    if (!response.ok) throw new OpenIdError(`Steam answered with HTTP ${response.status}`);
    const lines = (await response.text()).split('\n');
    return lines.includes(`ns:${OPENID_NS}`) && lines.includes('is_valid:true');
  }

  private checkAssertion(query: URLSearchParams, expectedReturnTo: string): string {
    const keys = [...query.keys()];
    if (new Set(keys).size !== keys.length) throw new OpenIdError('Repeated parameters');

    const expectations: [string, string][] = [
      ['openid.ns', OPENID_NS],
      ['openid.mode', 'id_res'],
      ['openid.op_endpoint', PROVIDER_URL],
      ['openid.return_to', expectedReturnTo],
    ];
    for (const [key, expected] of expectations) {
      if (query.get(key) !== expected) throw new OpenIdError(`Unexpected ${key}`);
    }

    const signedFields = query.get('openid.signed')?.split(',') ?? [];
    if (!REQUIRED_SIGNED_FIELDS.every((field) => signedFields.includes(field))) {
      throw new OpenIdError('Required fields are not signed');
    }

    // The nonce starts with a UTC timestamp. Steam itself refuses to confirm the same nonce twice.
    const issuedAt = Date.parse(query.get('openid.response_nonce')?.slice(0, 20) ?? '');
    if (!(Math.abs(Date.now() - issuedAt) <= NONCE_MAX_AGE_MS)) {
      throw new OpenIdError('Expired login response');
    }

    const claimedId = query.get('openid.claimed_id') ?? '';
    const steamId64 = CLAIMED_ID.exec(claimedId)?.[1];
    if (!steamId64 || !isSteamId64(steamId64) || query.get('openid.identity') !== claimedId) {
      throw new OpenIdError('Invalid Steam identity');
    }
    return steamId64;
  }
}
