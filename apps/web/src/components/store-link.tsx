import styles from './ui.module.css';

/** A game's name, which opens its Steam store page in a new tab. */
export function StoreLink({ game }: { game: { appid: number; name: string } }) {
  return (
    <a
      href={`https://store.steampowered.com/app/${game.appid}`}
      target="_blank"
      rel="noreferrer"
      className={styles.storeLink}
    >
      {game.name}
      <span className={styles.visuallyHidden}> (Steam store, opens in a new tab)</span>
    </a>
  );
}
