import type { AdvisedGames } from '@steam-family/api-types';
import { useEffect, useState } from 'react';
import { callApi } from './client-api';

const NO_GAMES: AdvisedGames = { library: [], wishlist: [] };
const MAX_GAMES_PER_REQUEST = 100;

/** The current state of the games that the advisor suggested. Answers make sense without them. */
export function useAdvisedGames(familyId: string, appids: number[], revision: number) {
  const [games, setGames] = useState(NO_GAMES);
  const list = appids.slice(-MAX_GAMES_PER_REQUEST).join(',');

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new revision loads the games again.
  useEffect(() => {
    if (list === '') return;
    const abort = new AbortController();
    callApi<AdvisedGames>(
      'GET',
      `/families/${familyId}/advisor/games?appids=${list}`,
      undefined,
      abort.signal,
    ).then(setGames, (cause) => {
      if (!abort.signal.aborted) console.warn('The suggested games are missing', cause);
    });
    return () => abort.abort();
  }, [familyId, list, revision]);

  return games;
}
