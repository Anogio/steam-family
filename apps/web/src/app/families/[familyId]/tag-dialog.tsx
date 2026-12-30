'use client';

import type { FamilyGame, Tag } from '@steam-family/api-types';
import { Dialog } from '@/components/dialog';
import { NameForm } from '@/components/name-form';
import ui from '@/components/ui.module.css';
import type { TagChoice } from '@/lib/tag-choices';
import styles from './library.module.css';

interface TagOption {
  tag: Tag;
  assigned: boolean;
  /** What the user last decided about it, if anything. */
  choice: TagChoice | undefined;
}

interface TagDialogProps {
  game: FamilyGame;
  options: TagOption[];
  /** Saves in the background. */
  onChoose: (tag: Tag, wanted: boolean) => void;
  onCreate: (name: string) => Promise<void>;
  onClose: () => void;
}

export function TagDialog({ game, options, onChoose, onCreate, onClose }: TagDialogProps) {
  return (
    <Dialog title={`Tags for ${game.name}`} onClose={onClose}>
      {options.length > 0 && (
        <div className={styles.choices}>
          {options.map(({ tag, assigned, choice }) => (
            <div key={tag.id} className={styles.choice}>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={assigned}
                  onChange={(event) => onChoose(tag, event.target.checked)}
                />
                {tag.name}
              </label>
              {choice?.status === 'saving' && (
                <span className={`${ui.hint} ${styles.slowSave}`}>Saving…</span>
              )}
              <span role="alert" className={ui.error}>
                {choice?.status === 'failed' && 'Not saved'}
              </span>
              {choice?.status === 'failed' && (
                <button
                  type="button"
                  className={styles.clear}
                  aria-label={`Try to save ${tag.name} again`}
                  onClick={() => onChoose(tag, choice.wanted)}
                >
                  Try again
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <NameForm
        label="New tag"
        submitLabel="Add"
        pendingLabel="Adding…"
        maxLength={40}
        clearOnSuccess
        onSubmit={onCreate}
      />
      <form method="dialog">
        <button type="submit" className={`${ui.button} ${styles.done}`}>
          Done
        </button>
      </form>
    </Dialog>
  );
}
