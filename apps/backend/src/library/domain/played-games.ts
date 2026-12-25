import type { GamePlaytime, SteamGame } from '../../steam/application/steam-gateway.ts';

/** A game that an account owns, or that it played without owning it, for example a borrowed one. */
export interface LibraryEntry extends SteamGame {
  isOwned: boolean;
}

export interface PreviousEntry extends GamePlaytime {
  isOwned: boolean;
}

interface PlaySources {
  owned: SteamGame[];
  recentlyPlayed: SteamGame[];
  /** Complete, but only known for the owner of the API key. */
  fullHistory: GamePlaytime[];
  previous: PreviousEntry[];
}

/**
 * Steam lists borrowed games for two weeks only, so their playtime is carried over from the
 * previous snapshot.
 */
export function mergeLibrary(sources: PlaySources): LibraryEntry[] {
  const { owned, recentlyPlayed, fullHistory, previous } = sources;
  const carriedOver = startedHidingPlaytime(owned, previous)
    ? []
    : previous.filter((game) => !game.isOwned);
  const ownedAppids = new Set(owned.map((game) => game.appid));
  const borrowed = new Map<number, LibraryEntry>();
  for (const game of [
    ...recentlyPlayed,
    ...[...fullHistory, ...carriedOver].map(withoutMetadata),
  ]) {
    if (ownedAppids.has(game.appid) || game.playtimeForever === 0) continue;
    const known = borrowed.get(game.appid) ?? { ...game, isOwned: false };
    const playtimeForever = Math.max(known.playtimeForever, game.playtimeForever);
    borrowed.set(game.appid, { ...known, playtimeForever });
  }
  return [...owned.map((game) => ({ ...game, isOwned: true })), ...borrowed.values()];
}

const MIN_COMPARED_GAMES = 5;
const MIN_MATCHING_SHARE = 0.9;

/**
 * Whether a history that Steam returned without a name belongs to the account that owns these
 * games. Different people do not share the same minutes on the same games. A few may differ,
 * because someone can be playing between the two requests.
 */
export function isHistoryOf(owned: SteamGame[], history: GamePlaytime[]): boolean {
  const minutesByAppid = new Map(history.map((game) => [game.appid, game.playtimeForever]));
  const played = owned.filter((game) => game.playtimeForever > 0);
  const matching = played.filter((game) => minutesByAppid.get(game.appid) === game.playtimeForever);
  return (
    played.length >= MIN_COMPARED_GAMES && matching.length >= played.length * MIN_MATCHING_SHARE
  );
}

/** Playtime never decreases, so a return to zero means that the account now keeps it private. */
function startedHidingPlaytime(owned: SteamGame[], previous: PreviousEntry[]): boolean {
  const unplayed = new Set(
    owned.filter((game) => game.playtimeForever === 0).map((game) => game.appid),
  );
  return previous.some((game) => game.playtimeForever > 0 && unplayed.has(game.appid));
}

function withoutMetadata({ appid, playtimeForever }: GamePlaytime): SteamGame {
  return { appid, playtimeForever, playtime2weeks: null, name: null, iconUrl: null };
}
