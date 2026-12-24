'use client';

import { useState } from 'react';
import styles from './ui.module.css';

interface ConfirmButtonProps {
  label: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
}

/** Asks for a second click before doing something that cannot be undone. */
export function ConfirmButton({ label, confirmLabel, pending, onConfirm }: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        className={`${styles.button} ${styles.danger}`}
        disabled={pending}
        onClick={() => setAsking(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <span className={styles.row}>
      <button
        type="button"
        className={`${styles.button} ${styles.danger}`}
        disabled={pending}
        onClick={onConfirm}
      >
        {confirmLabel}
      </button>
      <button type="button" className={styles.button} onClick={() => setAsking(false)}>
        Cancel
      </button>
    </span>
  );
}
