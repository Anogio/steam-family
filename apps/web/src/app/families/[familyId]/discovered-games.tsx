'use client';

import { useGames } from '@/lib/use-games';
import type { GameCardContext } from './game-card';
import { GameResults } from './game-results';

interface DiscoveredGamesProps {
  path: string;
  revision: number;
  cardContext: GameCardContext;
}

export function DiscoveredGames({ path, revision, cardContext }: DiscoveredGamesProps) {
  const results = useGames(path, revision);
  return (
    <>
      {/* Another selection takes the place of loading more. */}
      <GameResults results={{ ...results, nextCount: 0 }} cardContext={cardContext} />
      {results.page?.matchCount === 0 && !results.isOutdated && (
        <p>
          Nothing to discover right now. Games that you never played show up here once someone
          comments on them, unless their grade is below 6.
        </p>
      )}
    </>
  );
}
