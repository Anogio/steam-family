import type { WishlistGame } from '@steam-family/api-types';
import ui from '@/components/ui.module.css';
import { formatDate } from '@/lib/format';
import { memberName } from '@/lib/library';
import { GameCard, type GameCardContext } from '../game-card';
import styles from '../game-card.module.css';
import { MemberList } from '../member-list';

type WishlistGamesProps = GameCardContext & { games: WishlistGame[] };

/** Games that nobody has yet, with their price and who wishes for them. */
export function WishlistGames({ games, ...context }: WishlistGamesProps) {
  return (
    <ul className={styles.games}>
      {games.map((game) => (
        <WishlistCard key={game.appid} game={game} {...context} />
      ))}
    </ul>
  );
}

function WishlistCard({ game, ...context }: GameCardContext & { game: WishlistGame }) {
  const endsAt = game.price?.discount?.endsAt;
  return (
    <GameCard
      game={game}
      reviews={game.reviews}
      highlight={<Price game={game} />}
      facts={
        <>
          {game.comingSoon && <span>{game.comingSoon}</span>}
          {game.isDlc && <span>DLC</span>}
          {game.price?.isBundle && <span>Only sold in a bundle</span>}
        </>
      }
      {...context}
    >
      {endsAt && <p className={ui.hint}>Discount until {formatDate(endsAt)}</p>}
      <MemberList
        label="Wished for by"
        members={context.members
          .filter((member) => game.wishedBy.includes(member.steamAccountId))
          .map((member) => ({
            steamAccountId: member.steamAccountId,
            name: memberName(member),
            color: context.colors.get(member.steamAccountId),
          }))}
      />
    </GameCard>
  );
}

function Price({ game: { price, isFree } }: { game: WishlistGame }) {
  if (!price && !isFree) return null;
  return (
    <span className={styles.price}>
      {price?.discount && (
        <>
          <span className={styles.discount}>−{price.discount.percent}%</span>
          <s className={styles.original}>
            <span className={ui.visuallyHidden}>Usually </span>
            {price.discount.original}
          </s>
        </>
      )}
      {price ? price.current : 'Free'}
    </span>
  );
}
