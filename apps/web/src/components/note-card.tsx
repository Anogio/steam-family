import type { Note } from '@steam-family/api-types';
import type { ReactNode } from 'react';
import { formatDate } from '@/lib/format';
import { memberName } from '@/lib/library';
import { Avatar } from './avatar';
import styles from './note-card.module.css';
import { ThumbIcon } from './thumb-icon';
import ui from './ui.module.css';

interface NoteCardProps {
  note: Note;
  /** Buttons for the note's author. */
  actions?: ReactNode;
}

export function NoteCard({ note, actions }: NoteCardProps) {
  const author = memberName(note.author);
  return (
    <article className={styles.note}>
      <header className={styles.header}>
        <Avatar url={note.author.avatarUrl} name={author} size={24} />
        <span className={styles.author}>{author}</span>
        <span className={note.thumbsUp ? styles.up : styles.down}>
          <ThumbIcon up={note.thumbsUp} />
          <span className={ui.visuallyHidden}>{note.thumbsUp ? 'Thumbs up' : 'Thumbs down'}</span>
        </span>
        <time dateTime={note.createdAt} className={ui.hint}>
          {formatDate(note.createdAt)}
        </time>
        {actions}
      </header>
      <p className={styles.text}>{note.text}</p>
    </article>
  );
}
