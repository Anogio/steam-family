'use client';

import type { Game, Member, NewsItem, NewsPage, Tag } from '@steam-family/api-types';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { CommentCard } from '@/components/comment-card';
import { StoreLink } from '@/components/store-link';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { memberName } from '@/lib/library';
import { type NewsKind, newsPath } from '@/lib/news';
import { useAction } from '@/lib/use-action';
import { useGameReviews } from '@/lib/use-game-reviews';
import { GameList } from '../game-list';
import { useGameCards } from '../use-game-cards';
import { AddedGames } from './added-games';
import styles from './news-feed.module.css';
import { NewsHeader } from './news-header';

/** Decided by the API. */
const PAGE_SIZE = 20;

interface NewsFeedProps {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  initialTags: Tag[];
  /** Shows only these, or everything. */
  kind: NewsKind | undefined;
  firstPage: NewsPage;
}

export function NewsFeed({ familyId, kind, firstPage, ...family }: NewsFeedProps) {
  const [{ items, itemCount, games }, setPage] = useState(firstPage);
  const { pending, error, run } = useAction();
  const reviews = useGameReviews(games);
  const { cardContext, dialogs } = useGameCards({
    familyId,
    ...family,
    onChange: () => void run(reload),
  });

  function loadPage(offset: number) {
    return callApi<NewsPage>('GET', newsPath(familyId, kind, offset));
  }

  async function loadMore() {
    const next = await loadPage(items.length);
    setPage((current) => mergePages([current, next]));
  }

  /** Loads as many items as are shown. */
  async function reload() {
    const offsets = [0];
    for (let offset = PAGE_SIZE; offset < items.length; offset += PAGE_SIZE) offsets.push(offset);
    setPage(mergePages(await Promise.all(offsets.map(loadPage))));
  }

  const renderGames = (shown: Game[]) => (
    <GameList games={shown} reviews={reviews} {...cardContext} />
  );

  return (
    <>
      {items.length === 0 ? (
        <EmptyFeed familyId={familyId} kind={kind} />
      ) : (
        <ul className={styles.feed}>
          {items.map((item) => (
            <li key={item.id} className={styles.item}>
              <NewsItemContent item={item} games={games} renderGames={renderGames} />
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      {items.length < itemCount && (
        <button
          type="button"
          className={`${ui.button} ${styles.more}`}
          disabled={pending}
          onClick={() => run(loadMore)}
        >
          {pending ? 'Loading…' : 'Load more'}
        </button>
      )}
      {dialogs}
    </>
  );
}

const NOTHING_YET = {
  all: 'Nothing yet. Games that are new to the family show up here within a day, and comments right away.',
  games_added: 'No new games yet. Games that are new to the family show up here within a day.',
  comment: 'No comments yet. Add one from the card of any game.',
};

function EmptyFeed({ familyId, kind }: Pick<NewsFeedProps, 'familyId' | 'kind'>) {
  return (
    <>
      <p>{NOTHING_YET[kind ?? 'all']}</p>
      <p>
        <Link href={`/families/${familyId}`} className={`${ui.button} ${ui.primary}`}>
          Go to the library
        </Link>
      </p>
    </>
  );
}

interface NewsItemContentProps {
  item: NewsItem;
  games: Game[];
  renderGames: (games: Game[]) => ReactNode;
}

function NewsItemContent({ item, games, renderGames }: NewsItemContentProps) {
  const find = (appid: number) => games.find((game) => game.appid === appid);
  if (item.kind === 'games_added') {
    return (
      <AddedGames
        member={item.member}
        games={item.appids.flatMap((appid) => find(appid) ?? [])}
        date={item.date}
        renderGames={renderGames}
      />
    );
  }
  const { comment } = item;
  const game = find(item.game.appid);
  return (
    <>
      <NewsHeader member={comment.author} date={item.date}>
        {memberName(comment.author)} commented on{' '}
        {game ? game.name : <StoreLink game={item.game} />}
      </NewsHeader>
      {game ? renderGames([game]) : <CommentCard comment={comment} gameName={item.game.name} />}
    </>
  );
}

/** What happened between two requests moves older items to a later page. */
function mergePages(pages: NewsPage[]): NewsPage {
  const unique = <T, K>(values: T[], key: (value: T) => K) => [
    ...new Map(values.map((value) => [key(value), value])).values(),
  ];
  return {
    items: unique(
      pages.flatMap((page) => page.items),
      (item) => item.id,
    ),
    games: unique(
      pages.flatMap((page) => page.games),
      (game) => game.appid,
    ),
    itemCount: pages.at(-1)?.itemCount ?? 0,
  };
}
