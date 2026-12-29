import type { Comment } from '@steam-family/api-types';
import { type ReactNode, useState } from 'react';
import { excerpt } from '@/lib/excerpt';
import { formatDate } from '@/lib/format';
import { memberName } from '@/lib/library';
import { Avatar } from './avatar';
import styles from './comment-card.module.css';
import { Dialog } from './dialog';
import ui from './ui.module.css';

const EXCERPT_LENGTH = 500;

interface CommentCardProps {
  comment: Comment;
  gameName: string;
  /** Buttons for the comment's author. */
  actions?: ReactNode;
}

export function CommentCard({ comment, gameName, actions }: CommentCardProps) {
  const [expanded, setExpanded] = useState(false);
  const author = memberName(comment.author);
  const isLong = comment.text.length > EXCERPT_LENGTH;
  const grade = comment.grade !== null && <span className={styles.grade}>{comment.grade}/10</span>;
  return (
    <article className={styles.comment}>
      <header className={styles.header}>
        <Avatar url={comment.author.avatarUrl} name={author} size={24} />
        <span className={styles.author}>{author}</span>
        {grade}
        <time dateTime={comment.createdAt} className={ui.hint}>
          {formatDate(comment.createdAt)}
        </time>
        {actions}
      </header>
      <p className={styles.text}>{excerpt(comment.text, EXCERPT_LENGTH)}</p>
      {isLong && (
        <button
          type="button"
          className={styles.more}
          aria-label={`Display more of the comment by ${author} on ${gameName}`}
          onClick={() => setExpanded(true)}
        >
          Display more
        </button>
      )}
      {expanded && (
        <Dialog title={`${author} on ${gameName}`} wide onClose={() => setExpanded(false)}>
          <p>
            {grade}{' '}
            <time dateTime={comment.createdAt} className={ui.hint}>
              {formatDate(comment.createdAt)}
            </time>
          </p>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: lets the keyboard scroll, and keeps the focus from starting below the text */}
          <div className={`${styles.text} ${styles.fullText}`} tabIndex={0}>
            {comment.text}
          </div>
          <form method="dialog">
            <button type="submit" className={`${ui.button} ${styles.close}`}>
              Close
            </button>
          </form>
        </Dialog>
      )}
    </article>
  );
}
