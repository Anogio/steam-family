'use client';

import ui from '@/components/ui.module.css';
import { pluralize } from '@/lib/format';
import { useGameReviews } from '@/lib/use-game-reviews';
import type { useGames } from '@/lib/use-games';
import type { GameCardContext } from './game-card';
import { GameList } from './game-list';
import styles from './library.module.css';

interface GameResultsProps {
  results: ReturnType<typeof useGames>;
  cardContext: GameCardContext;
}

/** The games that are loaded so far, with a button for the next ones. */
export function GameResults({ results, cardContext }: GameResultsProps) {
  const { page, isOutdated, error, retry, nextCount, isLoadingMore, loadMore } = results;
  const reviews = useGameReviews(page?.games ?? []);
  return (
    <div className={styles.gameResults} aria-busy={isOutdated || isLoadingMore}>
      {page && page.games.length > 0 && (
        <GameList games={page.games} reviews={reviews} {...cardContext} />
      )}
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      {error && isOutdated && (
        <button type="button" className={`${ui.button} ${styles.more}`} onClick={retry}>
          Try again
        </button>
      )}
      {!isOutdated && nextCount > 0 && (
        <button
          type="button"
          className={`${ui.button} ${styles.more}`}
          disabled={isLoadingMore}
          onClick={loadMore}
        >
          {isLoadingMore ? 'Loading…' : `Load ${pluralize(nextCount, 'more game', 'more games')}`}
        </button>
      )}
    </div>
  );
}
