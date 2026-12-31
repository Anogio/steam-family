'use client';

import type { Member, Tag, Wishlist } from '@steam-family/api-types';
import { useCallback, useEffect, useState } from 'react';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { pluralize } from '@/lib/format';
import { listMemberNames } from '@/lib/library';
import { useAction } from '@/lib/use-action';
import styles from '../library.module.css';
import { LibraryBar } from '../library-bar';
import { SearchField } from '../search-field';
import { useGameCards } from '../use-game-cards';
import { WishlistGames } from './wishlist-games';

interface WishlistViewProps {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  initialTags: Tag[];
}

/** Loads in the browser, because Steam takes a moment to answer. */
export function WishlistView({ familyId, members, ...family }: WishlistViewProps) {
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [search, setSearch] = useState('');
  const { pending, error, run } = useAction();
  const load = useCallback(
    () =>
      run(async () =>
        setWishlist(await callApi<Wishlist>('GET', `/families/${familyId}/wishlist`)),
      ),
    [familyId, run],
  );
  useEffect(() => void load(), [load]);
  const { cardContext, dialogs } = useGameCards({
    familyId,
    members,
    ...family,
    canGrade: () => false,
    onChange: load,
  });

  const games = wishlist?.games ?? [];
  const text = search.trim().toLowerCase();
  const matches = games.filter((game) => game.name.toLowerCase().includes(text));
  const privateMembers = members.filter((member) =>
    wishlist?.privateMemberIds.includes(member.steamAccountId),
  );

  return (
    <>
      <LibraryBar familyId={familyId} current="wishlist">
        {games.length > 0 && (
          <SearchField value={search} onChange={setSearch} onClear={() => setSearch('')} />
        )}
      </LibraryBar>
      <section className={ui.section} aria-busy={pending}>
        <h1 className={ui.visuallyHidden}>Wishlist</h1>
        {!wishlist && !error && <p role="status">Asking Steam for wishlists and prices…</p>}
        {error && (
          <>
            <p role="alert" className={ui.error}>
              {error}
            </p>
            <button
              type="button"
              className={`${ui.button} ${styles.more}`}
              disabled={pending}
              onClick={load}
            >
              Try again
            </button>
          </>
        )}
        {privateMembers.length > 0 && (
          <p className={styles.notice}>
            Steam does not let us read the wishlist of {listMemberNames(privateMembers)}. It shows
            up here once “My profile” and “Game details” are Public in Steam’s privacy settings.
          </p>
        )}
        {wishlist && games.length === 0 && (
          <p>Nothing here. Games that members add to their Steam wishlist show up on this page.</p>
        )}
        {games.length > 0 && (
          <p className={ui.hint} role="status">
            {text === ''
              ? pluralize(games.length, 'game')
              : `${matches.length} of ${pluralize(games.length, 'game')}`}
          </p>
        )}
        <WishlistGames games={matches} {...cardContext} />
      </section>
      {dialogs}
    </>
  );
}
