import { useEffect, useRef, useState } from 'react';

/** Long enough to not search on every keystroke. */
const SEARCH_DELAY_MS = 250;

/** The text being typed. It is applied after a pause, and follows `applied` when that changes. */
export function useSearchText(applied: string, apply: (search: string) => void) {
  const [text, setText] = useState(applied);
  const lastApplied = useRef(applied);
  const latestApply = useRef(apply);

  useEffect(() => {
    latestApply.current = apply;
  });

  useEffect(() => {
    if (applied === lastApplied.current) return;
    lastApplied.current = applied;
    setText(applied);
  }, [applied]);

  useEffect(() => {
    const search = text.trim();
    if (search === lastApplied.current) return;
    const timer = setTimeout(() => {
      lastApplied.current = search;
      latestApply.current(search);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return [text, setText] as const;
}
