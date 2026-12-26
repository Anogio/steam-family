import { useRef } from 'react';
import ui from '@/components/ui.module.css';
import { MAX_SEARCH_LENGTH } from '@/lib/library';
import styles from './search-field.module.css';

interface SearchFieldProps {
  value: string;
  onChange: (text: string) => void;
  onClear: () => void;
}

export function SearchField({ value, onChange, onClear }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);

  function clear() {
    onClear();
    input.current?.focus();
  }

  return (
    <div className={styles.search}>
      <input
        ref={input}
        type="search"
        className={`${ui.input} ${styles.input}`}
        placeholder="Find a game"
        aria-label="Find a game"
        maxLength={MAX_SEARCH_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value !== '' && (
        <button type="button" className={styles.clear} aria-label="Clear search" onClick={clear}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.75" />
          </svg>
        </button>
      )}
    </div>
  );
}
