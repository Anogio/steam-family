import type { ReactNode } from 'react';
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
  sortSelect: ReactNode;
}

export function LibraryDisplay({
  matchCount,
  gameCount,
  isFiltered,
  onClearFilters,
  canGroup,
  grouped,
  onGroupedChange,
  sortSelect,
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
      {sortSelect}
    </div>
  );
}
