'use client';

import { pluralize } from '@/lib/format';
import { useGames } from '@/lib/use-games';
import type { GameRowContext } from './game-list';
import { GameResults } from './game-results';
import styles from './library.module.css';

interface GameGroupProps {
  title: string;
  path: string;
  revision: number;
  rowContext: GameRowContext;
}

/** The games of one tag, which load independently of other groups. Hidden when there are none. */
export function GameGroup({ title, path, revision, rowContext }: GameGroupProps) {
  const results = useGames(path, revision);
  const matchCount = results.page?.matchCount ?? 0;
  if (matchCount === 0 && !results.error) return null;
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle}>
        {title}
        <span className={styles.count}>{pluralize(matchCount, 'game')}</span>
      </h2>
      <GameResults results={results} rowContext={rowContext} />
    </section>
  );
}
