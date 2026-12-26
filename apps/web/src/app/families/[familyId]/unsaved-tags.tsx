import ui from '@/components/ui.module.css';
import type { TagChoice } from '@/lib/tag-choices';
import styles from './unsaved-tags.module.css';

interface UnsavedTagsProps {
  choices: TagChoice[];
  onRetry: (choice: TagChoice) => void;
  onDismiss: () => void;
}

/** Tells about changes that failed after the dialog was closed. */
export function UnsavedTags({ choices, onRetry, onDismiss }: UnsavedTagsProps) {
  const [first] = choices;
  return (
    <div role="alert" className={styles.anchor}>
      {first && (
        <div className={styles.notice}>
          <p>
            {choices.length === 1
              ? `The tag "${first.tag.name}" on ${first.game.name} was not saved.`
              : `${choices.length} tag changes were not saved.`}
          </p>
          <div className={ui.row}>
            <button type="button" className={ui.button} onClick={() => choices.forEach(onRetry)}>
              Try again
            </button>
            <button type="button" className={`${ui.button} ${ui.quiet}`} onClick={onDismiss}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
