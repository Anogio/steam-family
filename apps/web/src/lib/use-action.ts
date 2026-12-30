'use client';

import { useCallback, useState } from 'react';
import { errorMessage } from './client-api';

/** Tracks one user action at a time, with its pending state and error message. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (action: () => Promise<void>): Promise<void> => {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }, []);

  return { pending, error, run };
}
