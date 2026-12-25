'use client';

import type { Game, Tag } from '@steam-family/api-types';
import { Dialog } from '@/components/dialog';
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
  const { pending, error, run } = useAction();

  return (
    <Dialog title={`Tags for ${game.name}`} onClose={onClose}>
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
      <form method="dialog">
        <button type="submit" className={`${ui.button} ${styles.done}`}>
          Done
        </button>
      </form>
    </Dialog>
  );
}
