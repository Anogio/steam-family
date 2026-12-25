import type { SteamProfile } from '@steam-family/api-types';

export function filterProfiles(profiles: SteamProfile[], search: string): SteamProfile[] {
  const needle = search.trim().toLowerCase();
  return profiles.filter((profile) => profile.displayName.toLowerCase().includes(needle));
}

/** Whether the text designates one account, unlike a name that is still being typed. */
export function isExactReference(text: string): boolean {
  return /steamcommunity\.com\/(profiles|id)\/[^/]/i.test(text) || /^\s*\d{17}\s*$/.test(text);
}
