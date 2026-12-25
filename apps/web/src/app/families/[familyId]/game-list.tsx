import type { Game, GameReviews, Member, Note, Tag } from '@steam-family/api-types';
import type { CSSProperties } from 'react';
import { GameCover } from '@/components/game-cover';
import { NoteCard } from '@/components/note-card';
import { StoreLink } from '@/components/store-link';
import ui from '@/components/ui.module.css';
import { formatDate, formatMonth, formatPlaytime, formatSize, pluralize } from '@/lib/format';
import { memberName, sharesPlaytime } from '@/lib/library';
import { useGameReviews } from '@/lib/use-game-reviews';
import styles from './game-list.module.css';

/** What every list of the library needs to show its games. */
export interface GameCardContext {
  tags: Tag[];
  members: Member[];
  colors: Map<string, string>;
  currentSteamAccountId: string;
  onEditTags: (game: Game) => void;
  onEditNote: (game: Game) => void;
}

type GameListProps = GameCardContext & { games: Game[] };

export function GameList({ games, ...context }: GameListProps) {
  const reviews = useGameReviews(games);
  return (
    <ul className={styles.games}>
      {games.map((game) => (
        <GameCard key={game.appid} game={game} reviews={reviews.get(game.appid)} {...context} />
      ))}
    </ul>
  );
}

type GameCardProps = GameCardContext & { game: Game; reviews: GameReviews | undefined };

function GameCard({ game, reviews, tags, members, colors, ...props }: GameCardProps) {
  const playtimes = game.playtimes.flatMap((playtime) => {
    const member = members.find(
      (candidate) => candidate.steamAccountId === playtime.steamAccountId,
    );
    if (!member) return [];
    const style = { '--member': colors.get(playtime.steamAccountId) } as CSSProperties;
    return [{ ...playtime, style, name: memberName(member), known: sharesPlaytime(member) }];
  });
  const recentPlaytimes = playtimes
    .flatMap(({ playtime2weeks, ...playtime }) =>
      playtime2weeks ? [{ ...playtime, playtime2weeks }] : [],
    )
    .toSorted((a, b) => b.playtime2weeks - a.playtime2weeks);
  const isPlaytimeKnown = playtimes.some((playtime) => playtime.known);
  const gameTags = tags.filter((tag) => game.tagIds.includes(tag.id));
  const isOwnNote = (note: Note) => note.author.steamAccountId === props.currentSteamAccountId;

  return (
    <li className={styles.game}>
      <GameCover game={game} />
      <div className={styles.heading}>
        <h3 className={styles.name}>
          <StoreLink game={game} />
        </h3>
        <p className={styles.total}>
          {isPlaytimeKnown ? formatPlaytime(game.playtimeForever) : 'Unknown'}
        </p>
        <p className={styles.reviews}>
          {reviews && (
            <span title={pluralize(reviews.reviewCount, 'Steam review')}>
              {reviews.label} · {reviews.percentPositive}%
            </span>
          )}
        </p>
        <p className={styles.facts}>
          {game.releaseDate && (
            <span title={`Released ${formatDate(game.releaseDate)}`}>
              {formatMonth(game.releaseDate)}
            </span>
          )}
          {game.installedSize !== null && (
            <span title="Installed size on Windows">{formatSize(game.installedSize)}</span>
          )}
        </p>
      </div>
      <div className={styles.body}>
        <div className={styles.bar} aria-hidden="true">
          {playtimes
            .filter((playtime) => playtime.playtimeForever > 0)
            .map((playtime) => (
              <span
                key={playtime.steamAccountId}
                style={{ ...playtime.style, flexGrow: playtime.playtimeForever }}
              />
            ))}
        </div>
        <ul className={styles.memberPlaytimes} aria-label="Playtime by member">
          {playtimes.map(({ steamAccountId, style, name, known, playtimeForever }) => (
            <li key={steamAccountId} style={style}>
              {name}{' '}
              <span className={styles.soft}>
                {known ? formatPlaytime(playtimeForever) : 'not shared'}
              </span>
            </li>
          ))}
        </ul>
        {game.playtime2weeks !== null && game.playtime2weeks > 0 && (
          <div className={styles.recent}>
            <p className={styles.soft}>{formatPlaytime(game.playtime2weeks)} in 2 weeks</p>
            <ul className={styles.memberPlaytimes} aria-label="Playtime in 2 weeks by member">
              {recentPlaytimes.map(({ steamAccountId, style, name, playtime2weeks }) => (
                <li key={steamAccountId} style={style}>
                  {name} <span className={styles.soft}>{formatPlaytime(playtime2weeks)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {game.addedAt && <p className={ui.hint}>Added {formatDate(game.addedAt)}</p>}
        {game.notes.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            actions={
              isOwnNote(note) && (
                <button
                  type="button"
                  className={styles.edit}
                  aria-label={`Edit your note on ${game.name}`}
                  onClick={() => props.onEditNote(game)}
                >
                  Edit
                </button>
              )
            }
          />
        ))}
        <div className={styles.tags}>
          {gameTags.map((tag) => (
            <span key={tag.id} className={styles.tag}>
              {tag.name}
            </span>
          ))}
          <button
            type="button"
            className={styles.edit}
            aria-label={`Edit tags of ${game.name}`}
            onClick={() => props.onEditTags(game)}
          >
            {gameTags.length > 0 ? 'Edit tags' : 'Add tag'}
          </button>
          {!game.notes.some(isOwnNote) && (
            <button
              type="button"
              className={styles.edit}
              aria-label={`Add a note to ${game.name}`}
              onClick={() => props.onEditNote(game)}
            >
              Add note
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
