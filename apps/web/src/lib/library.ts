import type { Member, SortOrder } from '@steam-family/api-types';
import { formatDate, pluralize } from './format';

export interface GameQuery {
  search: string;
  /** Games must carry all of these. */
  tagIds: string[];
  /** Only games without any tag. */
  untagged?: boolean;
  /** Only games that the user never played, whether or not they own them. */
  unplayedByMe: boolean;
  /** Only games that someone in the family wrote a note about. */
  annotated: boolean;
  sort: SortOrder;
}

export const DEFAULT_GAME_QUERY: GameQuery = {
  search: '',
  tagIds: [],
  unplayedByMe: false,
  annotated: false,
  sort: 'playtime_desc',
};

export function gamesPath(familyId: string, query: GameQuery): string {
  const parameters = new URLSearchParams({ sort: query.sort });
  if (query.search) parameters.set('search', query.search);
  if (query.tagIds.length > 0) parameters.set('tags', query.tagIds.join(','));
  if (query.untagged) parameters.set('untagged', 'true');
  if (query.unplayedByMe) parameters.set('unplayedByMe', 'true');
  if (query.annotated) parameters.set('annotated', 'true');
  return `/families/${encodeURIComponent(familyId)}/library?${parameters}`;
}

export function memberName(member: { displayName: string | null; steamId64: string }): string {
  return member.displayName ?? member.steamId64;
}

export function sharesPlaytime(member: Member): boolean {
  return member.snapshot?.reportsPlaytime ?? false;
}

/** Without it, every game would wrongly look unplayed. */
export function isPlaytimeKnown(member: Member): boolean {
  return member.libraryState === 'empty' || sharesPlaytime(member);
}

/** Whether the member's games are missing from the library for a reason other than owning none. */
export function isOwnershipUnknown(member: Member): boolean {
  return member.snapshot === null;
}

export function describeLibrary(member: Member): string {
  const { snapshot, libraryState } = member;
  if (!snapshot) {
    if (libraryState === 'unavailable') return 'Library is private';
    return member.lastSyncStatus === 'error' ? 'Collection failed' : 'Not collected yet';
  }
  if (libraryState === 'empty') return 'Owns no games';
  const parts = [pluralize(snapshot.gameCount, 'game')];
  if (snapshot.gameCount > 0 && !snapshot.reportsPlaytime) parts.push('playtime not shared');
  if (libraryState === 'stale') parts.push(`as of ${formatDate(snapshot.collectedAt)}`);
  return parts.join(', ');
}
