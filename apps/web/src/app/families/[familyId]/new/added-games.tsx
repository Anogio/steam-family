import type { AccountSummary, Game } from '@steam-family/api-types';
import { type ReactNode, useState } from 'react';
import ui from '@/components/ui.module.css';
import { pluralize } from '@/lib/format';
import { memberName } from '@/lib/library';
import styles from './news-feed.module.css';
import { NewsHeader } from './news-header';

/** Keeps a large bundle from filling the page. */
const COLLAPSED_COUNT = 6;

interface AddedGamesProps {
  member: AccountSummary;
  games: Game[];
  date: string;
  renderGames: (games: Game[]) => ReactNode;
}

export function AddedGames({ member, games, date, renderGames }: AddedGamesProps) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? games : games.slice(0, COLLAPSED_COUNT);
  return (
    <>
      <NewsHeader member={member} date={date}>
        {memberName(member)} added {pluralize(games.length, 'game')}
      </NewsHeader>
      {renderGames(visible)}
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
