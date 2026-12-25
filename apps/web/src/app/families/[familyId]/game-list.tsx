import type { Game, GameReviews, Member, Note, Tag } from '@steam-family/api-types';
import type { CSSProperties } from 'react';
import { NoteCard } from '@/components/note-card';
import { StoreLink } from '@/components/store-link';
import ui from '@/components/ui.module.css';
import { formatDate, formatPlaytime, pluralize } from '@/lib/format';
import { memberName, sharesPlaytime } from '@/lib/library';
import { useGameReviews } from '@/lib/use-game-reviews';
import styles from './library.module.css';

/** What every list of the library needs to show its rows. */
export interface GameRowContext {
  tags: Tag[];
  members: Member[];
  colors: Map<string, string>;
  longestPlaytime: number;
  currentSteamAccountId: string;
  onEditTags: (game: Game) => void;
  onEditNote: (game: Game) => void;
}

type GameListProps = GameRowContext & { games: Game[] };

export function GameList({ games, ...rowProps }: GameListProps) {
  const reviews = useGameReviews(games);
  return (
    <ul className={styles.games}>
      {games.map((game) => (
        <GameRow key={game.appid} game={game} reviews={reviews.get(game.appid)} {...rowProps} />
      ))}
    </ul>
  );
}

type GameRowProps = GameRowContext & { game: Game; reviews: GameReviews | undefined };

function GameRow({
  game,
  reviews,
  tags,
  members,
  colors,
  longestPlaytime,
  ...props
}: GameRowProps) {
  const playtimes = game.playtimes.flatMap((playtime) => {
    const member = members.find(
      (candidate) => candidate.steamAccountId === playtime.steamAccountId,
    );
    if (!member) return [];
    const style = { '--member': colors.get(playtime.steamAccountId) } as CSSProperties;
    return [{ ...playtime, style, name: memberName(member), known: sharesPlaytime(member) }];
  });
  const gameTags = tags.filter((tag) => game.tagIds.includes(tag.id));
  const isOwnNote = (note: Note) => note.author.steamAccountId === props.currentSteamAccountId;
  const isPlaytimeKnown = playtimes.some((playtime) => playtime.known);

  return (
    <li className={styles.game}>
      {game.iconUrl ? (
        <img
          src={game.iconUrl}
          alt=""
          width={32}
          height={32}
          loading="lazy"
          className={styles.icon}
        />
      ) : (
        <span className={styles.icon} style={{ height: 32 }} />
      )}
      <div>
        <h3 className={styles.gameName}>
          <StoreLink game={game} />
        </h3>
        {reviews && (
          <p className={ui.hint} title={pluralize(reviews.reviewCount, 'Steam review')}>
            {reviews.label} · {reviews.percentPositive}%
          </p>
        )}
        {game.addedAt && <p className={ui.hint}>Added {formatDate(game.addedAt)}</p>}
        <div className={styles.tags}>
          {gameTags.map((tag) => (
            <span key={tag.id} className={styles.tag}>
              {tag.name}
            </span>
          ))}
          <button
            type="button"
            className={styles.editTags}
            aria-label={`Edit tags of ${game.name}`}
            onClick={() => props.onEditTags(game)}
          >
            {gameTags.length > 0 ? 'Edit tags' : 'Add tag'}
          </button>
          {!game.notes.some(isOwnNote) && (
            <button
              type="button"
              className={styles.editTags}
              aria-label={`Add a note to ${game.name}`}
              onClick={() => props.onEditNote(game)}
            >
              Add note
            </button>
          )}
        </div>
      </div>
      <div className={styles.playtime}>
        <div className={styles.bar} aria-hidden="true">
          {playtimes
            .filter((playtime) => playtime.playtimeForever > 0)
            .map((playtime) => (
              <span
                key={playtime.steamAccountId}
                style={{
                  ...playtime.style,
                  width: `${(playtime.playtimeForever / longestPlaytime) * 100}%`,
                  background: 'var(--member)',
                }}
              />
            ))}
        </div>
        <ul className={styles.memberPlaytimes} aria-label="Playtime by member">
          {playtimes.map((playtime) => (
            <li
              key={playtime.steamAccountId}
              className={styles.memberPlaytime}
              style={playtime.style}
            >
              <span>
                {playtime.name}{' '}
                <span className={styles.soft}>
                  {playtime.known ? formatPlaytime(playtime.playtimeForever) : 'not shared'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.total}>
        <div className={styles.totalValue}>
          {isPlaytimeKnown ? formatPlaytime(game.playtimeForever) : 'Unknown'}
        </div>
        {game.playtime2weeks !== null && (
          <div className={styles.recent}>{formatPlaytime(game.playtime2weeks)} in 2 weeks</div>
        )}
      </div>
      {game.notes.length > 0 && (
        <div className={styles.notes}>
          {game.notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              actions={
                isOwnNote(note) && (
                  <button
                    type="button"
                    className={styles.editTags}
                    aria-label={`Edit your note on ${game.name}`}
                    onClick={() => props.onEditNote(game)}
                  >
                    Edit
                  </button>
                )
              }
            />
          ))}
        </div>
      )}
    </li>
  );
}
