'use client';

import { type CSSProperties, useState } from 'react';
import ui from '@/components/ui.module.css';
import type { Game, Member, Tag } from '@/lib/api-types';
import { formatPlaytime, pluralize } from '@/lib/format';
import { memberName, sharesPlaytime } from '@/lib/library';
import styles from './library.module.css';

/** Large libraries hold thousands of games, so rows are added on demand. */
const PAGE_SIZE = 100;

interface GameListProps {
  games: Game[];
  tags: Tag[];
  members: Member[];
  colors: Map<string, string>;
  longestPlaytime: number;
  onEditTags: (appid: number) => void;
}

export function GameList({ games, ...rowProps }: GameListProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  if (games.length === 0) return null;
  const hiddenCount = games.length - limit;
  return (
    <>
      <ul className={styles.games}>
        {games.slice(0, limit).map((game) => (
          <GameRow key={game.appid} game={game} {...rowProps} />
        ))}
      </ul>
      {hiddenCount > 0 && (
        <button
          type="button"
          className={`${ui.button} ${styles.more}`}
          onClick={() => setLimit(limit + PAGE_SIZE)}
        >
          Show {pluralize(Math.min(PAGE_SIZE, hiddenCount), 'more game', 'more games')}
        </button>
      )}
    </>
  );
}

type GameRowProps = Omit<GameListProps, 'games'> & { game: Game };

function GameRow({ game, tags, members, colors, longestPlaytime, onEditTags }: GameRowProps) {
  const owners = game.owners.flatMap((owner) => {
    const member = members.find((candidate) => candidate.steamAccountId === owner.steamAccountId);
    if (!member) return [];
    const style = { '--member': colors.get(owner.steamAccountId) } as CSSProperties;
    return [{ ...owner, style, name: memberName(member), known: sharesPlaytime(member) }];
  });
  const gameTags = tags.filter((tag) => game.tagIds.includes(tag.id));
  const isPlaytimeKnown = owners.some((owner) => owner.known);

  return (
    <li className={styles.game}>
      {game.iconUrl ? (
        <img
          src={game.iconUrl}
          alt=""
          width={32}
          height={32}
          loading="lazy"
          className={styles.icon}
        />
      ) : (
        <span className={styles.icon} style={{ height: 32 }} />
      )}
      <div>
        <h3 className={styles.gameName}>{game.name}</h3>
        <div className={styles.tags}>
          {gameTags.map((tag) => (
            <span key={tag.id} className={styles.tag}>
              {tag.name}
            </span>
          ))}
          <button
            type="button"
            className={styles.editTags}
            aria-label={`Edit tags of ${game.name}`}
            onClick={() => onEditTags(game.appid)}
          >
            {gameTags.length > 0 ? 'Edit' : 'Add tag'}
          </button>
        </div>
      </div>
      <div className={styles.playtime}>
        <div className={styles.bar} aria-hidden="true">
          {owners
            .filter((owner) => owner.playtimeForever > 0)
            .map((owner) => (
              <span
                key={owner.steamAccountId}
                style={{
                  ...owner.style,
                  width: `${(owner.playtimeForever / longestPlaytime) * 100}%`,
                  background: 'var(--member)',
                }}
              />
            ))}
        </div>
        <ul className={styles.owners} aria-label="Owners">
          {owners.map((owner) => (
            <li key={owner.steamAccountId} className={styles.owner} style={owner.style}>
              <span>
                {owner.name}{' '}
                <span className={styles.soft}>
                  {owner.known ? formatPlaytime(owner.playtimeForever) : 'not shared'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.total}>
        <div className={styles.totalValue}>
          {isPlaytimeKnown ? formatPlaytime(game.playtimeForever) : 'Unknown'}
        </div>
        {game.playtime2weeks !== null && (
          <div className={styles.recent}>{formatPlaytime(game.playtime2weeks)} in 2 weeks</div>
        )}
      </div>
    </li>
  );
}
