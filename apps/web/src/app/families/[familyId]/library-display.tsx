import type { SortOrder } from '@steam-family/api-types';
import ui from '@/components/ui.module.css';
import { pluralize } from '@/lib/format';
import styles from './library.module.css';

interface LibraryDisplayProps {
  matchCount: number;
  gameCount: number;
  isFiltered: boolean;
  onClearFilters: () => void;
  canGroup: boolean;
  grouped: boolean;
  onGroupedChange: (grouped: boolean) => void;
  sort: SortOrder;
  onSortChange: (sort: SortOrder) => void;
}

export function LibraryDisplay({
  matchCount,
  gameCount,
  isFiltered,
  onClearFilters,
  canGroup,
  grouped,
  onGroupedChange,
  sort,
  onSortChange,
}: LibraryDisplayProps) {
  return (
    <div className={styles.display}>
      <div className={styles.results}>
        <p className={styles.resultCount} aria-live="polite">
          {isFiltered
            ? `${matchCount} of ${pluralize(gameCount, 'game')}`
            : pluralize(gameCount, 'game')}
        </p>
        {isFiltered && (
          <button
            type="button"
            className={styles.editTags}
            aria-label="Clear search and filters"
            onClick={onClearFilters}
          >
            Clear
          </button>
        )}
      </div>
      {canGroup && (
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={grouped}
            onChange={(event) => onGroupedChange(event.target.checked)}
          />
          Group by tag
        </label>
      )}
      <select
        className={ui.input}
        aria-label="Sort by"
        value={sort}
        onChange={(event) => onSortChange(event.target.value as SortOrder)}
      >
        <option value="playtime_desc">Most played</option>
        <option value="recent_playtime_desc">Most played recently</option>
        <option value="playtime_asc">Least played</option>
        <option value="added_desc">Recently added</option>
        <option value="name_asc">Name</option>
      </select>
    </div>
  );
}
