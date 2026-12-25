'use client';

import type { NewsItem, NewsPage } from '@steam-family/api-types';
import Link from 'next/link';
import { useState } from 'react';
import { CommentCard } from '@/components/comment-card';
import { GameCover } from '@/components/game-cover';
import { StoreLink } from '@/components/store-link';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { useAction } from '@/lib/use-action';
import { AddedGames } from './added-games';
import styles from './news-feed.module.css';

interface NewsFeedProps {
  familyId: string;
  firstPage: NewsPage;
}

export function NewsFeed({ familyId, firstPage }: NewsFeedProps) {
  const [{ items, itemCount }, setPage] = useState(firstPage);
  const { pending, error, run } = useAction();

  async function loadMore() {
    const next = await callApi<NewsPage>(
      'GET',
      `/families/${familyId}/news?offset=${items.length}`,
    );
    // What happened since the last request moves older items to a later page.
    const known = new Set(items.map((item) => item.id));
    setPage({
      items: [...items, ...next.items.filter((item) => !known.has(item.id))],
      itemCount: next.itemCount,
    });
  }

  if (items.length === 0) {
    return (
      <>
        <p>
          Nothing yet. Games that are new to the family show up here within a day, and comments
          right away.
        </p>
        <p>
          <Link href={`/families/${familyId}`} className={`${ui.button} ${ui.primary}`}>
            Go to the library
          </Link>
        </p>
      </>
    );
  }
  return (
    <>
      <ul className={styles.feed}>
        {items.map((item) => (
          <li key={item.id} className={styles.item}>
            <NewsItemContent item={item} />
          </li>
        ))}
      </ul>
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
    </>
  );
}

function NewsItemContent({ item }: { item: NewsItem }) {
  if (item.kind === 'games_added') {
    return <AddedGames member={item.member} games={item.games} date={item.date} />;
  }
  return (
    <>
      <h2 className={styles.title}>
        <span className={styles.commentdCover}>
          <GameCover game={item.game} />
        </span>
        <StoreLink game={item.game} />
      </h2>
      <CommentCard comment={item.comment} />
    </>
  );
}
