import type { Comment, FamilyGame, GameReviews, Member, Tag } from '@steam-family/api-types';
import type { ReactNode } from 'react';
import { CommentCard } from '@/components/comment-card';
import { GameCover } from '@/components/game-cover';
import { StoreLink } from '@/components/store-link';
import { formatDate, formatMonth, pluralize } from '@/lib/format';
import styles from './game-card.module.css';

/** What every view needs to show game cards. */
export interface GameCardContext {
  tags: Tag[];
  members: Member[];
  colors: Map<string, string>;
  currentSteamAccountId: string;
  isTagged: (game: FamilyGame, tagId: string) => boolean;
  onEditTags: (game: FamilyGame) => void;
  onEditComment: (game: FamilyGame) => void;
}

type GameCardProps = GameCardContext & {
  game: FamilyGame;
  reviews: GameReviews | null | undefined;
  /** The number that matters most, next to the name. */
  highlight: ReactNode;
  /** Shown after the release date. */
  facts?: ReactNode;
  children: ReactNode;
};

/** A game of any view, with the tags and comments of the family. */
export function GameCard({ game, reviews, highlight, facts, children, ...context }: GameCardProps) {
  const gameTags = context.tags.filter((tag) => context.isTagged(game, tag.id));
  const isOwnComment = (comment: Comment) =>
    comment.author.steamAccountId === context.currentSteamAccountId;

  return (
    <li className={styles.game}>
      <GameCover game={game} />
      <div className={styles.heading}>
        <h3 className={styles.name}>
          <StoreLink game={game} />
        </h3>
        <div className={styles.highlight}>{highlight}</div>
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
          {facts}
        </p>
      </div>
      <div className={styles.body}>
        {children}
        {game.comments.map((comment) => (
          <CommentCard
            key={comment.id}
            comment={comment}
            gameName={game.name}
            actions={
              isOwnComment(comment) && (
                <button
                  type="button"
                  className={styles.edit}
                  aria-label={`Edit your comment on ${game.name}`}
                  onClick={() => context.onEditComment(game)}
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
            onClick={() => context.onEditTags(game)}
          >
            {gameTags.length > 0 ? 'Edit tags' : 'Add tag'}
          </button>
          {!game.comments.some(isOwnComment) && (
            <button
              type="button"
              className={styles.edit}
              aria-label={`Add a comment to ${game.name}`}
              onClick={() => context.onEditComment(game)}
            >
              Add comment
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
