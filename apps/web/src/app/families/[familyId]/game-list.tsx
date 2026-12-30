import type { Game, GameReviews } from '@steam-family/api-types';
import ui from '@/components/ui.module.css';
import { formatDate, formatPlaytime, formatSize } from '@/lib/format';
import { memberName, sharesPlaytime } from '@/lib/library';
import { GameCard, type GameCardContext } from './game-card';
import styles from './game-card.module.css';
import { MemberList, memberColor } from './member-list';

type GameListProps = GameCardContext & {
  games: Game[];
  reviews: ReadonlyMap<number, GameReviews>;
};

/** Games of the library, with who played them. */
export function GameList({ games, reviews, ...context }: GameListProps) {
  return (
    <ul className={styles.games}>
      {games.map((game) => (
        <LibraryCard key={game.appid} game={game} reviews={reviews.get(game.appid)} {...context} />
      ))}
    </ul>
  );
}

type LibraryCardProps = GameCardContext & { game: Game; reviews: GameReviews | undefined };

function LibraryCard({ game, reviews, ...context }: LibraryCardProps) {
  const playtimes = game.playtimes.flatMap(({ steamAccountId, ...playtime }) => {
    const member = context.members.find((candidate) => candidate.steamAccountId === steamAccountId);
    if (!member) return [];
    const color = context.colors.get(steamAccountId);
    const known = sharesPlaytime(member);
    return [{ ...playtime, steamAccountId, color, name: memberName(member), known }];
  });
  const recentPlaytimes = playtimes
    .flatMap(({ playtime2weeks, ...playtime }) =>
      playtime2weeks ? [{ ...playtime, playtime2weeks }] : [],
    )
    .toSorted((a, b) => b.playtime2weeks - a.playtime2weeks);
  const isPlaytimeKnown = playtimes.some((playtime) => playtime.known);

  return (
    <GameCard
      game={game}
      reviews={reviews}
      highlight={isPlaytimeKnown ? formatPlaytime(game.playtimeForever) : 'Unknown'}
      facts={
        game.installedSize !== null && (
          <span title="Installed size on Windows">{formatSize(game.installedSize)}</span>
        )
      }
      {...context}
    >
      <div className={styles.bar} aria-hidden="true">
        {playtimes
          .filter((playtime) => playtime.playtimeForever > 0)
          .map(({ steamAccountId, color, playtimeForever }) => (
            <span
              key={steamAccountId}
              style={{ ...memberColor(color), flexGrow: playtimeForever }}
            />
          ))}
      </div>
      <MemberList
        label="Playtime by member"
        members={playtimes.map(({ known, playtimeForever, ...member }) => ({
          ...member,
          detail: known ? formatPlaytime(playtimeForever) : 'not shared',
        }))}
      />
      {game.playtime2weeks !== null && game.playtime2weeks > 0 && (
        <div className={styles.recent}>
          <p className={styles.soft}>{formatPlaytime(game.playtime2weeks)} in 2 weeks</p>
          <MemberList
            label="Playtime in 2 weeks by member"
            members={recentPlaytimes.map(({ playtime2weeks, ...member }) => ({
              ...member,
              detail: formatPlaytime(playtime2weeks),
            }))}
          />
        </div>
      )}
      {game.addedAt && <p className={ui.hint}>Added {formatDate(game.addedAt)}</p>}
    </GameCard>
  );
}
