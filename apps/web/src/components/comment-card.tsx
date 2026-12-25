import type { Comment } from '@steam-family/api-types';
import type { ReactNode } from 'react';
import { formatDate } from '@/lib/format';
import { memberName } from '@/lib/library';
import { Avatar } from './avatar';
import styles from './comment-card.module.css';
import ui from './ui.module.css';

interface CommentCardProps {
  comment: Comment;
  /** Buttons for the comment's author. */
  actions?: ReactNode;
}

export function CommentCard({ comment, actions }: CommentCardProps) {
  const author = memberName(comment.author);
  return (
    <article className={styles.comment}>
      <header className={styles.header}>
        <Avatar url={comment.author.avatarUrl} name={author} size={24} />
        <span className={styles.author}>{author}</span>
        <span className={styles.grade}>{comment.grade}/10</span>
        <time dateTime={comment.createdAt} className={ui.hint}>
          {formatDate(comment.createdAt)}
        </time>
        {actions}
      </header>
      <p className={styles.text}>{comment.text}</p>
    </article>
  );
}
