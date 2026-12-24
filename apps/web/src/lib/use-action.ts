'use client';

import { useState } from 'react';
import { ApiError } from './client-api';

/** Tracks one user action at a time, with its pending state and error message. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>): Promise<void> {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      if (!(cause instanceof ApiError)) console.error(cause);
      setError(cause instanceof ApiError ? cause.message : 'Something went wrong. Try again.');
    } finally {
      setPending(false);
    }
  }

  return { pending, error, run };
}
