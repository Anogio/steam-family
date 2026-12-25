import type { Game, Member, Tag } from './api-types';
import { formatDate, pluralize } from './format';

export type SortOrder = 'playtime_desc' | 'recent_playtime_desc' | 'playtime_asc' | 'name_asc';

export interface LibraryFilter {
  search: string;
  /** Games must carry all of these. */
  tagIds: string[];
  /** Keeps the games that this member never played, whether or not they own them. */
  unplayedBy: string | null;
  sort: SortOrder;
}

export interface GameGroup {
  key: string;
  title: string;
  games: Game[];
}

const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

const byPlaytime = (a: Game, b: Game) =>
  b.playtimeForever - a.playtimeForever || byName.compare(a.name, b.name);

const comparators: Record<SortOrder, (a: Game, b: Game) => number> = {
  playtime_desc: byPlaytime,
  recent_playtime_desc: (a, b) =>
    (b.playtime2weeks ?? 0) - (a.playtime2weeks ?? 0) || byPlaytime(a, b),
  playtime_asc: (a, b) => a.playtimeForever - b.playtimeForever || byName.compare(a.name, b.name),
  name_asc: (a, b) => byName.compare(a.name, b.name),
};

export function filterGames(
  games: Game[],
  { search, tagIds, unplayedBy, sort }: LibraryFilter,
): Game[] {
  const needle = search.trim().toLowerCase();
  return games
    .filter(
      (game) =>
        game.name.toLowerCase().includes(needle) &&
        tagIds.every((tagId) => game.tagIds.includes(tagId)) &&
        (unplayedBy === null || !hasPlayed(game, unplayedBy)),
    )
    .toSorted(comparators[sort]);
}

function hasPlayed(game: Game, steamAccountId: string): boolean {
  return game.playtimes.some(
    (playtime) => playtime.steamAccountId === steamAccountId && playtime.playtimeForever > 0,
  );
}

/** A game with several tags appears in each of their groups. */
export function groupByTag(games: Game[], tags: Tag[]): GameGroup[] {
  const groups = tags.map((tag) => ({
    key: tag.id,
    title: tag.name,
    games: games.filter((game) => game.tagIds.includes(tag.id)),
  }));
  const untagged = games.filter((game) => game.tagIds.length === 0);
  return [...groups, { key: 'untagged', title: 'Untagged', games: untagged }].filter(
    (group) => group.games.length > 0,
  );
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
    if (member.isCollecting) return 'Collecting library…';
    if (libraryState === 'unavailable') return 'Library is private';
    return member.lastSyncStatus === 'error' ? 'Collection failed' : 'Not collected yet';
  }
  if (libraryState === 'empty') return 'Owns no games';
  const parts = [pluralize(snapshot.gameCount, 'game')];
  if (snapshot.gameCount > 0 && !snapshot.reportsPlaytime) parts.push('playtime not shared');
  if (libraryState === 'stale') parts.push(`as of ${formatDate(snapshot.collectedAt)}`);
  return parts.join(', ');
}
