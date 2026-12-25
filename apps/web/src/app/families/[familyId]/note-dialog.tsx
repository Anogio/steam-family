'use client';

import type { Game, Note } from '@steam-family/api-types';
import { type FormEvent, useId, useRef, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { ThumbIcon } from '@/components/thumb-icon';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { useAction } from '@/lib/use-action';
import styles from './library.module.css';

const MAX_LENGTH = 500;

interface NoteDialogProps {
  familyId: string;
  game: Game;
  /** The user's own note, if they wrote one already. */
  note: Note | undefined;
  onChange: () => void;
  onClose: () => void;
}

export function NoteDialog({ familyId, game, note, onChange, onClose }: NoteDialogProps) {
  const [text, setText] = useState(note?.text ?? '');
  const [thumbsUp, setThumbsUp] = useState(note?.thumbsUp);
  const { pending, error, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const textId = useId();
  const path = `/families/${familyId}/games/${game.appid}/note`;

  function close() {
    form.current?.closest('dialog')?.close();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await callApi('PUT', path, { text, thumbsUp });
      onChange();
      close();
    });
  }

  function remove() {
    void run(async () => {
      await callApi('DELETE', path);
      onChange();
      close();
    });
  }

  return (
    <Dialog title={`Your note on ${game.name}`} onClose={onClose}>
      <form ref={form} onSubmit={submit} className={styles.noteForm}>
        <fieldset className={styles.chips}>
          <legend className={ui.visuallyHidden}>Would you recommend it?</legend>
          {[true, false].map((up) => (
            <label key={String(up)} className={styles.thumb}>
              <input
                type="radio"
                name="thumbsUp"
                required
                checked={thumbsUp === up}
                onChange={() => setThumbsUp(up)}
              />
              <ThumbIcon up={up} />
              {up ? 'Thumbs up' : 'Thumbs down'}
            </label>
          ))}
        </fieldset>
        <div className={ui.field}>
          <label htmlFor={textId} className={ui.label}>
            Note
          </label>
          <textarea
            id={textId}
            className={ui.input}
            rows={4}
            value={text}
            maxLength={MAX_LENGTH}
            required
            onChange={(event) => setText(event.target.value)}
          />
          <p className={ui.hint}>Everyone in the family can read it.</p>
        </div>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
        <div className={ui.row}>
          <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={pending}>
            {pending ? 'Saving…' : 'Save note'}
          </button>
          <button type="button" className={ui.button} onClick={close}>
            Cancel
          </button>
          {note && (
            <button
              type="button"
              className={`${ui.button} ${ui.danger}`}
              disabled={pending}
              onClick={remove}
            >
              Delete note
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
