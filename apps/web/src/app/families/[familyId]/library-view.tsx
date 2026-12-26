'use client';

import type { Member, SortOrder, Tag } from '@steam-family/api-types';
import Link from 'next/link';
import { useRef, useState } from 'react';
import ui from '@/components/ui.module.css';
import {
  canFilterUnplayed,
  gamesPath,
  isOwnershipUnknown,
  memberName,
  toGameQuery,
} from '@/lib/library';
import { type FirstPage, useGames } from '@/lib/use-games';
import { useLibraryUrl } from '@/lib/use-library-url';
import { useSearchText } from '@/lib/use-search-text';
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
  const { state, update } = useLibraryUrl();
  const [searchText, setSearchText] = useSearchText(state.search, (search) =>
    update({ search }, 'replace'),
  );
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
    update({ search: '' }, 'replace');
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
            <SortSelect className={styles.barSort} value={query.sort} onChange={sortBy} />
          </>
        )}
      </LibraryBar>
      <div ref={content} className={styles.library}>
        <h1 className={ui.visuallyHidden}>Library</h1>

        {unknownMembers.length > 0 && gameCount > 0 && (
          <p className={styles.notice}>
            Games owned only by {listNames(unknownMembers)} are missing here, because we could not
            read {unknownMembers.length === 1 ? 'that library' : 'those libraries'}.{' '}
            <Link href={`/families/${familyId}/members`}>See members</Link>
          </p>
        )}

        {gameCount === 0 ? (
          <EmptyLibrary familyId={familyId} hasUnknownMembers={unknownMembers.length > 0} />
        ) : (
          <>
            <LibraryFilters
              tags={tags}
              selectedTagIds={query.tagIds}
              onToggleTag={toggleTag}
              onlyUnplayed={query.unplayedByMe}
              canFilterUnplayed={canFilterUnplayed(members, currentSteamAccountId)}
              onOnlyUnplayedChange={(unplayedByMe) => update({ unplayedByMe })}
            />
            <LibraryDisplay
              matchCount={matchCount}
              gameCount={gameCount}
              isFiltered={isFiltered}
              onClearFilters={clearFilters}
              canGroup={tags.length > 0}
              grouped={grouped}
              onGroupedChange={(groupedByTag) => update({ groupedByTag })}
              sortSelect={
                <SortSelect className={styles.displaySort} value={query.sort} onChange={sortBy} />
              }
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

        {dialogs}
      </div>
    </>
  );
}

function listNames(members: Member[]): string {
  return new Intl.ListFormat('en', { type: 'disjunction' }).format(members.map(memberName));
}
