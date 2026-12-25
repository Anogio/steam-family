'use client';

import { type FormEvent, useId, useRef, useState } from 'react';
import { useAction } from '@/lib/use-action';
import { FieldError } from './field-error';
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
  const [submitted, setSubmitted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { pending, error, run } = useAction();
  const id = useId();
  const isEmpty = value.trim() === '';

  function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (isEmpty) return input.current?.focus();
    void run(async () => {
      await props.onSubmit(value);
      if (!props.clearOnSuccess) return;
      setValue('');
      setSubmitted(false);
    });
  }

  return (
    <form onSubmit={submit} noValidate className={styles.field}>
      {!props.hideLabel && (
        <label htmlFor={id} className={styles.label}>
          {props.label}
        </label>
      )}
      <div className={styles.row}>
        <input
          ref={input}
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
          aria-invalid={submitted && isEmpty}
          aria-describedby={`${id}-error`}
        />
        <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={pending}>
          {pending ? props.pendingLabel : props.submitLabel}
        </button>
      </div>
      <FieldError id={`${id}-error`}>{submitted && isEmpty ? 'Enter a name' : error}</FieldError>
    </form>
  );
}
