import type { ReactNode } from 'react';
import styles from './ui.module.css';

/**
 * Says what is wrong with one field, below it. Forms use this with `noValidate`, because some
 * mobile browsers do not show the messages of their own validation.
 */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className={styles.error}>
      {children}
    </p>
  );
}
