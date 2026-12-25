import type { GameSummary } from '@steam-family/api-types';
import styles from './game-cover.module.css';

/** Decorative: the name is always written next to it. */
export function GameCover({ game }: { game: GameSummary }) {
  return (
    <span className={styles.cover}>
      {game.coverUrl ? (
        <img src={game.coverUrl} alt="" width={460} height={215} loading="lazy" />
      ) : (
        game.iconUrl && (
          <img src={game.iconUrl} alt="" width={32} height={32} className={styles.icon} />
        )
      )}
    </span>
  );
}
