'use client';

import type { Comment, FamilyGame } from '@steam-family/api-types';
import { type FormEvent, useId, useRef, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { FieldError } from '@/components/field-error';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { formatCount } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import styles from './library.module.css';

/** Decided by the API. */
const MAX_LENGTH = 10_000;
/** From here on, the user is told how much room is left. */
const NEAR_MAX_LENGTH = 9_000;
const GRADES = Array.from({ length: 10 }, (_, index) => index + 1);

interface CommentDialogProps {
  familyId: string;
  game: FamilyGame;
  canGrade: boolean;
  /** The user's own comment, if they wrote one already. */
  comment: Comment | undefined;
  onChange: () => void;
  onClose: () => void;
}

export function CommentDialog({
  familyId,
  game,
  canGrade,
  comment,
  onChange,
  onClose,
}: CommentDialogProps) {
  const [text, setText] = useState(comment?.text ?? '');
  const [grade, setGrade] = useState(comment?.grade ?? null);
  const { pending, error, run } = useAction();
  const [submitted, setSubmitted] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const firstGrade = useRef<HTMLInputElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const lacksText = text.trim() === '';
  const path = `/families/${familyId}/games/${game.appid}/comment`;

  function close() {
    form.current?.closest('dialog')?.close();
  }

  function clearGrade() {
    setGrade(null);
    firstGrade.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (lacksText) return textArea.current?.focus();
    void run(async () => {
      await callApi('PUT', path, { text, grade });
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
    <Dialog title={`Your comment on ${game.name}`} wide onClose={onClose}>
      <form ref={form} onSubmit={submit} noValidate className={styles.commentForm}>
        {canGrade && (
          <fieldset className={styles.gradeField}>
            <legend>
              <span className={ui.label}>Grade out of 10</span>{' '}
              <span className={ui.hint}>(optional)</span>
            </legend>
            <div className={styles.grades}>
              {GRADES.map((choice) => (
                <label key={choice} className={styles.grade}>
                  <input
                    ref={choice === GRADES[0] ? firstGrade : undefined}
                    type="radio"
                    name="grade"
                    checked={grade === choice}
                    onChange={() => setGrade(choice)}
                  />
                  {choice}
                </label>
              ))}
            </div>
            {grade !== null && (
              <button
                type="button"
                className={`${styles.clear} ${styles.clearGrade}`}
                aria-label="Remove grade"
                onClick={clearGrade}
              >
                Remove
              </button>
            )}
          </fieldset>
        )}
        <div className={ui.field}>
          <label htmlFor={`${id}-text`} className={ui.label}>
            Comment
          </label>
          <textarea
            ref={textArea}
            id={`${id}-text`}
            className={`${ui.input} ${styles.commentText}`}
            rows={6}
            value={text}
            maxLength={MAX_LENGTH}
            required
            aria-invalid={submitted && lacksText}
            aria-describedby={`${id}-text-error`}
            onChange={(event) => setText(event.target.value)}
          />
          <FieldError id={`${id}-text-error`}>
            {submitted && lacksText && 'Write a comment'}
          </FieldError>
          <p className={ui.hint}>
            Everyone in the family can read it.
            {text.length >= NEAR_MAX_LENGTH &&
              ` ${formatCount(text.length)} of ${formatCount(MAX_LENGTH)} characters used.`}
          </p>
        </div>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
        <div className={ui.row}>
          <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={pending}>
            {pending ? 'Saving…' : 'Save comment'}
          </button>
          <button type="button" className={ui.button} onClick={close}>
            Cancel
          </button>
          {comment && (
            <button
              type="button"
              className={`${ui.button} ${ui.danger}`}
              disabled={pending}
              onClick={remove}
            >
              Delete comment
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
