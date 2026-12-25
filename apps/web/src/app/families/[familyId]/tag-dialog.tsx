'use client';

import type { Game, Tag } from '@steam-family/api-types';
import { useEffect, useId, useRef } from 'react';
import { NameForm } from '@/components/name-form';
import ui from '@/components/ui.module.css';
import { useAction } from '@/lib/use-action';
import styles from './library.module.css';

interface TagDialogProps {
  game: Game;
  tags: Tag[];
  onToggle: (tagId: string, assigned: boolean) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onClose: () => void;
}

export function TagDialog({ game, tags, onToggle, onCreate, onClose }: TagDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { pending, error, run } = useAction();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <div className={styles.dialogBody}>
        <h2 id={titleId}>Tags for {game.name}</h2>
        {tags.length > 0 && (
          <div className={styles.choices}>
            {tags.map((tag) => (
              <label key={tag.id} className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={game.tagIds.includes(tag.id)}
                  disabled={pending}
                  onChange={(event) => {
                    const assigned = event.target.checked;
                    void run(() => onToggle(tag.id, assigned));
                  }}
                />
                {tag.name}
              </label>
            ))}
          </div>
        )}
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
        <NameForm
          label="New tag"
          submitLabel="Add"
          pendingLabel="Adding…"
          maxLength={40}
          clearOnSuccess
          onSubmit={onCreate}
        />
        <button type="button" className={ui.button} onClick={() => dialog.current?.close()}>
          Done
        </button>
      </div>
    </dialog>
  );
}
