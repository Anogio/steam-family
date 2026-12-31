import { type FormEvent, type KeyboardEvent, useRef } from 'react';
import ui from '@/components/ui.module.css';
import styles from './advisor.module.css';

/** Decided by the API. */
const MAX_QUESTION_LENGTH = 2_000;

interface QuestionFormProps {
  value: string;
  isAnswering: boolean;
  onChange: (text: string) => void;
  onAsk: () => void;
}

export function QuestionForm({ value, isAnswering, onChange, onAsk }: QuestionFormProps) {
  const form = useRef<HTMLFormElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!isAnswering && value.trim() !== '') onAsk();
  }

  /** On phones, the keyboard has no other key for a new line. */
  function askOnEnter(event: KeyboardEvent) {
    const isNewLine = event.shiftKey || event.nativeEvent.isComposing;
    if (event.key !== 'Enter' || isNewLine || matchMedia('(pointer: coarse)').matches) return;
    event.preventDefault();
    form.current?.requestSubmit();
  }

  return (
    <form ref={form} className={styles.form} onSubmit={submit}>
      <textarea
        className={`${ui.input} ${styles.question}`}
        rows={1}
        placeholder="What are you in the mood for?"
        aria-label="Your question"
        maxLength={MAX_QUESTION_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={askOnEnter}
      />
      <button
        type="submit"
        className={`${ui.button} ${ui.primary}`}
        disabled={isAnswering || value.trim() === ''}
      >
        Ask
      </button>
    </form>
  );
}
