import type { Game, GameReviews } from '@steam-family/api-types';
import { useEffect, useRef, useState } from 'react';
import { callApi } from './client-api';

const MAX_GAMES_PER_REQUEST = 100;

/** Steam's reviews by AppID. They arrive after the games, and are left out if Steam fails. */
export function useGameReviews(games: Game[]): ReadonlyMap<number, GameReviews> {
  const [reviews, setReviews] = useState<ReadonlyMap<number, GameReviews>>(new Map());
  const requested = useRef(new Set<number>());

  useEffect(() => {
    const appids = games.map((game) => game.appid).filter((id) => !requested.current.has(id));
    for (let start = 0; start < appids.length; start += MAX_GAMES_PER_REQUEST) {
      const batch = appids.slice(start, start + MAX_GAMES_PER_REQUEST);
      for (const appid of batch) requested.current.add(appid);
      callApi<GameReviews[]>('GET', `/steam/reviews?appids=${batch.join(',')}`).then(
        (found) =>
          setReviews(
            (current) => new Map([...current, ...found.map((r) => [r.appid, r] as const)]),
          ),
        (cause) => console.warn('Steam reviews are missing', cause),
      );
    }
  }, [games]);

  return reviews;
}
