import type { Member, SortOrder, Tag } from '@steam-family/api-types';
import { formatDate, pluralize } from './format';

export interface GameQuery {
  search: string;
  /** Games must carry all of these. */
  tagIds: string[];
  /** Only games without any tag. */
  untagged?: boolean;
  /** Only games that the user never played, whether or not they own them. */
  unplayedByMe: boolean;
  sort: SortOrder;
}

/** What the address of the library says. */
export type LibraryState = Omit<GameQuery, 'untagged'> & { groupedByTag: boolean };

const DEFAULT_SORT: SortOrder = 'recent_playtime_desc';
/** In the order in which they are offered. */
export const SORT_LABELS: Record<SortOrder, string> = {
  recent_playtime_desc: 'Most played recently',
  my_playtime_desc: 'Most played by me',
  playtime_desc: 'Most played',
  grade_desc: 'Top rated',
  player_count_desc: 'Most distinct players',
  added_desc: 'Recently added',
};
/** Decided by the API. */
export const MAX_SEARCH_LENGTH = 200;

/** Anyone can write anything in an address, so what makes no sense is left out. */
export function parseLibraryState(parameters: URLSearchParams): LibraryState {
  const sort = parameters.get('sort') ?? '';
  return {
    search: (parameters.get('search') ?? '')
      .replaceAll('\0', '')
      .trim()
      .slice(0, MAX_SEARCH_LENGTH),
    tagIds: (parameters.get('tags') ?? '').split(',').filter(Boolean),
    unplayedByMe: parameters.get('unplayedByMe') === 'true',
    sort: Object.hasOwn(SORT_LABELS, sort) ? (sort as SortOrder) : DEFAULT_SORT,
    groupedByTag: parameters.get('groupedByTag') === 'true',
  };
}

/** Only names what differs from the plain library. */
export function libraryParameters(state: LibraryState): URLSearchParams {
  const parameters = filterParameters(state);
  if (state.sort !== DEFAULT_SORT) parameters.set('sort', state.sort);
  if (state.groupedByTag) parameters.set('groupedByTag', 'true');
  return parameters;
}

/** Leaves out filters that cannot apply, such as tags that were deleted since. */
export function toGameQuery(
  { groupedByTag: _, ...query }: LibraryState,
  tags: Tag[],
  members: Member[],
  currentSteamAccountId: string,
): GameQuery {
  return {
    ...query,
    tagIds: query.tagIds.filter((id) => tags.some((tag) => tag.id === id)),
    unplayedByMe: query.unplayedByMe && canFilterUnplayed(members, currentSteamAccountId),
  };
}

export function canFilterUnplayed(members: Member[], currentSteamAccountId: string): boolean {
  return members.some(
    (member) => member.steamAccountId === currentSteamAccountId && isPlaytimeKnown(member),
  );
}

export function gamesPath(familyId: string, query: GameQuery): string {
  const parameters = filterParameters(query);
  parameters.set('sort', query.sort);
  if (query.untagged) parameters.set('untagged', 'true');
  return `/families/${encodeURIComponent(familyId)}/library?${parameters}`;
}

/** Every seed gives another selection. */
export function discoverPath(familyId: string, seed: number): string {
  return `/families/${encodeURIComponent(familyId)}/library/discover?seed=${seed}`;
}

function filterParameters(
  query: Pick<GameQuery, 'search' | 'tagIds' | 'unplayedByMe'>,
): URLSearchParams {
  const parameters = new URLSearchParams();
  if (query.search) parameters.set('search', query.search);
  if (query.tagIds.length > 0) parameters.set('tags', query.tagIds.join(','));
  if (query.unplayedByMe) parameters.set('unplayedByMe', 'true');
  return parameters;
}

export function memberName(member: { displayName: string | null; steamId64: string }): string {
  return member.displayName ?? member.steamId64;
}

/** Such as "Alice, Bob, or Carol". */
export function listMemberNames(members: Member[]): string {
  return new Intl.ListFormat('en', { type: 'disjunction' }).format(members.map(memberName));
}

export function sharesPlaytime(member: Member): boolean {
  return member.library?.reportsPlaytime ?? false;
}

/** Without it, every game would wrongly look unplayed. */
export function isPlaytimeKnown(member: Member): boolean {
  return member.libraryState === 'empty' || sharesPlaytime(member);
}

/** Whether the member's games are missing from the library for a reason other than owning none. */
export function isOwnershipUnknown(member: Member): boolean {
  return member.library === null;
}

export function describeLibrary(member: Member): string {
  const { library, libraryState } = member;
  if (!library) {
    if (libraryState === 'unavailable') return 'Library is private';
    return member.lastSyncStatus === 'error' ? 'Collection failed' : 'Not collected yet';
  }
  if (libraryState === 'empty') return 'Owns no games';
  const parts = [pluralize(library.gameCount, 'game')];
  if (library.gameCount > 0 && !library.reportsPlaytime) parts.push('playtime not shared');
  if (libraryState === 'stale') parts.push(`as of ${formatDate(library.collectedAt)}`);
  return parts.join(', ');
}
