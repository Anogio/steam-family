import { isSteamId64 } from './steam-id.ts';

/** A custom URL name still has to be resolved by Steam. */
export type AccountReference =
  { kind: 'steam_id'; steamId64: string } | { kind: 'custom_url'; name: string };

const PROFILE_LINK =
  /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(profiles|id)\/([^/?#]+)(?:[/?#].*)?$/i;
const CUSTOM_URL_NAME = /^[a-z0-9_-]{2,32}$/i;
const SEVENTEEN_DIGITS = /^[0-9]{17}$/;

/** Understands a profile link, a SteamID64 or a custom URL name. */
export function parseAccountReference(text: string): AccountReference | undefined {
  const value = text.trim();
  const [, linkKind, linkValue] = PROFILE_LINK.exec(value) ?? [];
  if (linkKind?.toLowerCase() === 'profiles') return steamIdReference(linkValue ?? '');
  if (linkValue) return customUrlReference(linkValue);
  return SEVENTEEN_DIGITS.test(value) ? steamIdReference(value) : customUrlReference(value);
}

function steamIdReference(value: string): AccountReference | undefined {
  return isSteamId64(value) ? { kind: 'steam_id', steamId64: value } : undefined;
}

function customUrlReference(value: string): AccountReference | undefined {
  return CUSTOM_URL_NAME.test(value) ? { kind: 'custom_url', name: value } : undefined;
}
