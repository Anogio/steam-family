import type { SortOrder } from '@steam-family/api-types';
import ui from '@/components/ui.module.css';
import { SORT_LABELS } from '@/lib/library';

interface SortSelectProps {
  className: string | undefined;
  /** `null` while the games are in a random order. */
  value: SortOrder | null;
  onChange: (sort: SortOrder) => void;
}

export function SortSelect({ className, value, onChange }: SortSelectProps) {
  return (
    <select
      className={`${ui.input} ${className}`}
      aria-label="Sort by"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value as SortOrder)}
    >
      {value === null && (
        <option value="" hidden>
          Random
        </option>
      )}
      {Object.entries(SORT_LABELS).map(([sort, label]) => (
        <option key={sort} value={sort}>
          {label}
        </option>
      ))}
    </select>
  );
}
