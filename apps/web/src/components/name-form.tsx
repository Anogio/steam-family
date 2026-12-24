'use client';

import { type FormEvent, useId, useState } from 'react';
import { useAction } from '@/lib/use-action';
import styles from './ui.module.css';

interface NameFormProps {
  label: string;
  submitLabel: string;
  pendingLabel: string;
  maxLength: number;
  initialValue?: string;
  placeholder?: string;
  hideLabel?: boolean;
  autoFocus?: boolean;
  clearOnSuccess?: boolean;
  onSubmit: (name: string) => Promise<void>;
}

export function NameForm({ initialValue = '', ...props }: NameFormProps) {
  const [value, setValue] = useState(initialValue);
  const { pending, error, run } = useAction();
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await props.onSubmit(value);
      if (props.clearOnSuccess) setValue('');
    });
  }

  return (
    <form onSubmit={submit} className={styles.field}>
      {!props.hideLabel && (
        <label htmlFor={id} className={styles.label}>
          {props.label}
        </label>
      )}
      <div className={styles.row}>
        <input
          id={id}
          className={styles.input}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={props.hideLabel ? props.label : undefined}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          // biome-ignore lint/a11y/noAutofocus: used only for fields the user has just opened
          autoFocus={props.autoFocus}
          autoComplete="off"
          required
        />
        <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={pending}>
          {pending ? props.pendingLabel : props.submitLabel}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
