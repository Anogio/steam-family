import type { AccountSummary, GameSummary } from '@steam-family/api-types';
import { useState } from 'react';
import { Avatar } from '@/components/avatar';
import ui from '@/components/ui.module.css';
import { formatDate, pluralize } from '@/lib/format';
import { memberName } from '@/lib/library';
import { GameTitle } from './game-title';
import styles from './news-feed.module.css';

/** Keeps a large bundle from filling the page. */
const COLLAPSED_COUNT = 10;

interface AddedGamesProps {
  member: AccountSummary;
  games: GameSummary[];
  date: string;
}

export function AddedGames({ member, games, date }: AddedGamesProps) {
  const [expanded, setExpanded] = useState(false);
  const name = memberName(member);
  const visible = expanded ? games : games.slice(0, COLLAPSED_COUNT);
  return (
    <>
      <div className={styles.header}>
        <Avatar url={member.avatarUrl} name={name} size={24} />
        <h2 className={styles.title}>
          {name} added {pluralize(games.length, 'game')}
        </h2>
        <time dateTime={date} className={ui.hint}>
          {formatDate(date)}
        </time>
      </div>
      <ul className={styles.addedGames}>
        {visible.map((game) => (
          <li key={game.appid}>
            <GameTitle game={game} />
          </li>
        ))}
      </ul>
      {visible.length < games.length && (
        <button
          type="button"
          className={`${ui.button} ${styles.expand}`}
          onClick={() => setExpanded(true)}
        >
          Show all {games.length}
        </button>
      )}
    </>
  );
}
