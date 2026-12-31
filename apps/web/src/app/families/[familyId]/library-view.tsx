'use client';

import type { Member, SortOrder, Tag } from '@steam-family/api-types';
import Link from 'next/link';
import { useRef, useState } from 'react';
import ui from '@/components/ui.module.css';
import {
  canFilterUnplayed,
  discoverPath,
  gamesPath,
  isOwnershipUnknown,
  libraryParameters,
  listMemberNames,
  toGameQuery,
} from '@/lib/library';
import { type FirstPage, useGames } from '@/lib/use-games';
import { useLibraryUrl } from '@/lib/use-library-url';
import { useSearchText } from '@/lib/use-search-text';
import { DiscoverBar } from './discover-bar';
import { DiscoveredGames } from './discovered-games';
import { EmptyLibrary } from './empty-library';
import { GameGroup } from './game-group';
import { GameResults } from './game-results';
import styles from './library.module.css';
import { LibraryBar } from './library-bar';
import { LibraryDisplay } from './library-display';
import { LibraryFilters } from './library-filters';
import { SearchField } from './search-field';
import { SortSelect } from './sort-select';
import { useGameCards } from './use-game-cards';

interface LibraryViewProps {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  first: FirstPage;
  initialTags: Tag[];
}

export function LibraryView({
  familyId,
  currentSteamAccountId,
  members,
  first,
  initialTags,
}: LibraryViewProps) {
  const { state, update: updateUrl } = useLibraryUrl();
  /** Only lasts while the address stays the same, so that the back button leaves it too. */
  const [discovery, setDiscovery] = useState<{ seed: number; address: string } | null>(null);
  const isDiscovering = discovery?.address === libraryParameters(state).toString();
  const [searchText, setSearchText] = useSearchText(state.search, (search) => {
    // Starting to discover clears the search, which arrives here a moment later.
    if (search !== '') setDiscovery(null);
    updateUrl({ search }, 'replace');
  });
  /** Increases when tags or comments change, so that lists follow. */
  const [revision, setRevision] = useState(0);
  const { tags, cardContext, dialogs } = useGameCards({
    familyId,
    currentSteamAccountId,
    members,
    initialTags,
    onChange: () => setRevision((current) => current + 1),
  });

  const query = toGameQuery(state, tags, members, currentSteamAccountId);
  const results = useGames(gamesPath(familyId, query), revision, first);
  const { gameCount, matchCount } = results.page ?? first.page;
  const isFiltered = query.search !== '' || query.tagIds.length > 0 || query.unplayedByMe;
  const grouped = state.groupedByTag && tags.length > 0;
  const content = useRef<HTMLDivElement>(null);
  const unknownMembers = members.filter(isOwnershipUnknown);

  /** The search and the sort stay in reach far down the list, but their results start at the top. */
  function scrollToResults() {
    if (content.current && content.current.getBoundingClientRect().top < 0) {
      content.current.scrollIntoView();
    }
  }

  function update(...change: Parameters<typeof updateUrl>) {
    setDiscovery(null);
    updateUrl(...change);
  }

  function discover() {
    const plain = { search: '', tagIds: [], unplayedByMe: false };
    setDiscovery({
      seed: Math.floor(Math.random() * 2 ** 31),
      address: libraryParameters({ ...state, ...plain }).toString(),
    });
    setSearchText('');
    if (isFiltered) updateUrl(plain);
  }

  function search(text: string) {
    setSearchText(text);
    scrollToResults();
  }

  function sortBy(sort: SortOrder) {
    update({ sort });
    scrollToResults();
  }

  function clearSearch() {
    setSearchText('');
    updateUrl({ search: '' }, 'replace');
  }

  function toggleTag(tagId: string) {
    const { tagIds } = query;
    update({
      tagIds: tagIds.includes(tagId) ? tagIds.filter((id) => id !== tagId) : [...tagIds, tagId],
    });
  }

  function clearFilters() {
    setSearchText('');
    update({ search: '', tagIds: [], unplayedByMe: false });
  }

  const shownSort = isDiscovering ? null : query.sort;
  const phoneSort = (
    <SortSelect className={styles.displaySort} value={shownSort} onChange={sortBy} />
  );
  const groups = [
    ...tags.map((tag) => ({
      key: tag.id,
      title: tag.name,
      query: { ...query, tagIds: [...new Set([...query.tagIds, tag.id])] },
    })),
    { key: 'untagged', title: 'Untagged', query: { ...query, untagged: true } },
  ];

  return (
    <>
      <LibraryBar familyId={familyId} current="games">
        {gameCount > 0 && (
          <>
            <SearchField value={searchText} onChange={search} onClear={clearSearch} />
            <SortSelect className={styles.barSort} value={shownSort} onChange={sortBy} />
          </>
        )}
      </LibraryBar>
      <div ref={content} className={styles.library}>
        <h1 className={ui.visuallyHidden}>Library</h1>

        {unknownMembers.length > 0 && gameCount > 0 && (
          <p className={styles.notice}>
            Games owned only by {listMemberNames(unknownMembers)} are missing here, because we could
            not read {unknownMembers.length === 1 ? 'that library' : 'those libraries'}.{' '}
            <Link href={`/families/${familyId}/members`}>See members</Link>
          </p>
        )}

        {gameCount === 0 ? (
          <EmptyLibrary familyId={familyId} hasUnknownMembers={unknownMembers.length > 0} />
        ) : (
          <>
            <DiscoverBar
              isDiscovering={isDiscovering}
              canDiscover={canFilterUnplayed(members, currentSteamAccountId)}
              onDiscover={discover}
              onLeave={() => setDiscovery(null)}
            />
            <LibraryFilters
              tags={tags}
              selectedTagIds={query.tagIds}
              onToggleTag={toggleTag}
              onlyUnplayed={query.unplayedByMe}
              canFilterUnplayed={canFilterUnplayed(members, currentSteamAccountId)}
              onOnlyUnplayedChange={(unplayedByMe) => update({ unplayedByMe })}
            />
            {discovery && isDiscovering ? (
              <>
                {phoneSort}
                <DiscoveredGames
                  path={discoverPath(familyId, discovery.seed)}
                  revision={revision}
                  cardContext={cardContext}
                />
              </>
            ) : (
              <>
                <LibraryDisplay
                  matchCount={matchCount}
                  gameCount={gameCount}
                  isFiltered={isFiltered}
                  onClearFilters={clearFilters}
                  canGroup={tags.length > 0}
                  grouped={grouped}
                  onGroupedChange={(groupedByTag) => update({ groupedByTag })}
                  sortSelect={phoneSort}
                />

                {grouped ? (
                  groups.map((group) => (
                    <GameGroup
                      key={group.key}
                      title={group.title}
                      path={gamesPath(familyId, group.query)}
                      revision={revision}
                      cardContext={cardContext}
                    />
                  ))
                ) : (
                  <GameResults results={results} cardContext={cardContext} />
                )}
                {matchCount === 0 && !results.isOutdated && (
                  <p>No games match. Try another name or fewer filters.</p>
                )}
              </>
            )}
          </>
        )}

        {dialogs}
      </div>
    </>
  );
}
