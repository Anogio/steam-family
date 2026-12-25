import type { SortOrder } from '@steam-family/api-types';
import ui from '@/components/ui.module.css';
import { pluralize } from '@/lib/format';
import { SORT_LABELS } from '@/lib/library';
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
            className={styles.clear}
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
        {Object.entries(SORT_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
