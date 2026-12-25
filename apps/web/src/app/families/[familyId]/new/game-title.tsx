import type { GameSummary } from '@steam-family/api-types';
import { StoreLink } from '@/components/store-link';
import styles from './news-feed.module.css';

export function GameTitle({ game }: { game: GameSummary }) {
  return (
    <span className={styles.game}>
      {game.iconUrl && <img src={game.iconUrl} alt="" width={24} height={24} loading="lazy" />}
      <StoreLink game={game} />
    </span>
  );
}
