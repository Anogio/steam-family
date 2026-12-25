import type { Tag } from '@steam-family/api-types';
import ui from '@/components/ui.module.css';
import styles from './library.module.css';

interface LibraryFiltersProps {
  tags: Tag[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  onlyUnplayed: boolean;
  /** `false` when the user's own playtime is unknown. */
  canFilterUnplayed: boolean;
  onOnlyUnplayedChange: (onlyUnplayed: boolean) => void;
  onlyCommented: boolean;
  onOnlyCommentedChange: (onlyCommented: boolean) => void;
}

export function LibraryFilters({
  tags,
  selectedTagIds,
  onToggleTag,
  onlyUnplayed,
  canFilterUnplayed,
  onOnlyUnplayedChange,
  onlyCommented,
  onOnlyCommentedChange,
}: LibraryFiltersProps) {
  return (
    <fieldset className={styles.chips}>
      <legend className={ui.visuallyHidden}>Show only games that match all of these</legend>
      <button
        type="button"
        className={styles.chip}
        aria-pressed={onlyUnplayed}
        disabled={!canFilterUnplayed}
        onClick={() => onOnlyUnplayedChange(!onlyUnplayed)}
      >
        Unplayed by me
      </button>
      {!canFilterUnplayed && <span className={ui.hint}>Your playtime is not shared</span>}
      <button
        type="button"
        className={styles.chip}
        aria-pressed={onlyCommented}
        onClick={() => onOnlyCommentedChange(!onlyCommented)}
      >
        Commented
      </button>
      {tags.length > 0 && <span className={styles.divider} aria-hidden="true" />}
      {tags.map((tag) => (
        <button
          key={tag.id}
          type="button"
          className={styles.chip}
          aria-pressed={selectedTagIds.includes(tag.id)}
          onClick={() => onToggleTag(tag.id)}
        >
          {tag.name}
        </button>
      ))}
    </fieldset>
  );
}
