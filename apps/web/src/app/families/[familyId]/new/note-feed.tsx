'use client';

import type { NotePage } from '@steam-family/api-types';
import Link from 'next/link';
import { useState } from 'react';
import { NoteCard } from '@/components/note-card';
import { StoreLink } from '@/components/store-link';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { useAction } from '@/lib/use-action';
import styles from './note-feed.module.css';

interface NoteFeedProps {
  familyId: string;
  firstPage: NotePage;
}

export function NoteFeed({ familyId, firstPage }: NoteFeedProps) {
  const [{ notes, noteCount }, setPage] = useState(firstPage);
  const { pending, error, run } = useAction();

  async function loadMore() {
    const next = await callApi<NotePage>(
      'GET',
      `/families/${familyId}/notes?offset=${notes.length}`,
    );
    // Notes written since the last request move the others to a later page.
    const known = new Set(notes.map((note) => note.id));
    setPage({
      notes: [...notes, ...next.notes.filter((note) => !known.has(note.id))],
      noteCount: next.noteCount,
    });
  }

  if (notes.length === 0) {
    return (
      <>
        <p>Nobody has written a note yet. Add one to a game from the library.</p>
        <p>
          <Link href={`/families/${familyId}`} className={`${ui.button} ${ui.primary}`}>
            Go to the library
          </Link>
        </p>
      </>
    );
  }
  return (
    <>
      <ul className={styles.feed}>
        {notes.map((note) => (
          <li key={note.id} className={styles.item}>
            <h2 className={styles.game}>
              {note.game.iconUrl && (
                <img src={note.game.iconUrl} alt="" width={24} height={24} loading="lazy" />
              )}
              <StoreLink game={note.game} />
            </h2>
            <NoteCard note={note} />
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      {notes.length < noteCount && (
        <button
          type="button"
          className={`${ui.button} ${styles.more}`}
          disabled={pending}
          onClick={() => run(loadMore)}
        >
          {pending ? 'Loading…' : 'Load more notes'}
        </button>
      )}
    </>
  );
}
