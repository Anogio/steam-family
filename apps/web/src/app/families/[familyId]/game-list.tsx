import type { Game, GameReviews, Member, Note, Tag } from '@steam-family/api-types';
import { useState } from 'react';
import { Avatar } from '@/components/avatar';
import { GameCover } from '@/components/game-cover';
import { StoreLink } from '@/components/store-link';
import { ThumbIcon } from '@/components/thumb-icon';
import ui from '@/components/ui.module.css';
import { formatDate, formatPlaytime, pluralize } from '@/lib/format';
import { memberName, sharesPlaytime } from '@/lib/library';
import { useGameReviews } from '@/lib/use-game-reviews';
import styles from './game-list.module.css';

/** What every list of the library needs to show its games. */
export interface GameCardContext {
  tags: Tag[];
  members: Member[];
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

function GameCard({ game, reviews, tags, members, ...props }: GameCardProps) {
  const gameTags = tags.filter((tag) => game.tagIds.includes(tag.id));
  const hasOwnNote = game.notes.some(
    (note) => note.author.steamAccountId === props.currentSteamAccountId,
  );
  return (
    <li className={styles.game}>
      <GameCover game={game} />
      <div className={styles.body}>
        <h3 className={styles.name}>
          <StoreLink game={game} />
        </h3>
        <p className={styles.reviews}>
          {reviews && (
            <span title={pluralize(reviews.reviewCount, 'Steam review')}>
              {reviews.label} · {reviews.percentPositive}%
            </span>
          )}
        </p>
        <Players game={game} members={members} />
        <Activity game={game} />
        {gameTags.length > 0 && (
          <ul className={styles.tags} aria-label="Tags">
            {gameTags.map((tag) => (
              <li key={tag.id}>{tag.name}</li>
            ))}
          </ul>
        )}
        {game.notes.length > 0 && (
          <ul className={styles.notes} aria-label="Notes">
            {game.notes.map((note) => (
              <NoteLine key={note.id} note={note} />
            ))}
          </ul>
        )}
        <div className={styles.actions}>
          <button
            type="button"
            aria-label={`Edit tags of ${game.name}`}
            onClick={() => props.onEditTags(game)}
          >
            {gameTags.length > 0 ? 'Edit tags' : 'Add tag'}
          </button>
          <button
            type="button"
            aria-label={
              hasOwnNote ? `Edit your note on ${game.name}` : `Add a note to ${game.name}`
            }
            onClick={() => props.onEditNote(game)}
          >
            {hasOwnNote ? 'Edit note' : 'Add note'}
          </button>
        </div>
      </div>
    </li>
  );
}

/** Who owns or played the game. */
function Players({ game, members }: { game: Game; members: Member[] }) {
  return (
    <ul className={styles.players} aria-label="Playtime by member">
      {game.playtimes.map(({ steamAccountId, playtimeForever }) => {
        const member = members.find((candidate) => candidate.steamAccountId === steamAccountId);
        if (!member) return null;
        const name = memberName(member);
        return (
          <li key={steamAccountId} title={name}>
            <Avatar url={member.avatarUrl} name={name} size={22} />
            <span className={ui.visuallyHidden}>{name}</span>
            {describePlaytime(member, playtimeForever)}
          </li>
        );
      })}
    </ul>
  );
}

function describePlaytime(member: Member, minutes: number): string {
  if (!sharesPlaytime(member)) return 'not shared';
  return minutes > 0 ? formatPlaytime(minutes) : 'unplayed';
}

function Activity({ game }: { game: Game }) {
  const facts = [
    game.playtime2weeks ? `${formatPlaytime(game.playtime2weeks)} in 2 weeks` : null,
    game.addedAt ? `Added ${formatDate(game.addedAt)}` : null,
  ].filter((fact) => fact !== null);
  return facts.length > 0 && <p className={ui.hint}>{facts.join(' · ')}</p>;
}

/** Long notes are cut until they are clicked, so that they don't stretch a whole row of cards. */
function NoteLine({ note }: { note: Note }) {
  const [expanded, setExpanded] = useState(false);
  const author = memberName(note.author);
  return (
    <li>
      <span className={note.thumbsUp ? styles.up : styles.down}>
        <ThumbIcon up={note.thumbsUp} />
        <span className={ui.visuallyHidden}>{note.thumbsUp ? 'Thumbs up' : 'Thumbs down'}</span>
      </span>
      <button
        type="button"
        className={styles.noteText}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <strong>{author}</strong> {note.text}
      </button>
    </li>
  );
}
