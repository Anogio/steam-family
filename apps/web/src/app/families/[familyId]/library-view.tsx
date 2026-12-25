'use client';

import type { Game, Member, Tag } from '@steam-family/api-types';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import {
  canFilterUnplayed,
  gamesPath,
  isOwnershipUnknown,
  MAX_SEARCH_LENGTH,
  memberName,
  toGameQuery,
} from '@/lib/library';
import { type FirstPage, useGames } from '@/lib/use-games';
import { useLibraryUrl } from '@/lib/use-library-url';
import { useSearchText } from '@/lib/use-search-text';
import { CommentDialog } from './comment-dialog';
import { EmptyLibrary } from './empty-library';
import { GameGroup } from './game-group';
import { GameResults } from './game-results';
import styles from './library.module.css';
import { LibraryBar } from './library-bar';
import { LibraryDisplay } from './library-display';
import { LibraryFilters } from './library-filters';
import { TagDialog } from './tag-dialog';

const MEMBER_COLORS = 8;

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
  const [tags, setTags] = useState(initialTags);
  const { state, update } = useLibraryUrl();
  const [searchText, setSearchText] = useSearchText(state.search, (search) =>
    update({ search }, 'replace'),
  );
  const [taggedGame, setTaggedGame] = useState<Game | null>(null);
  const [annotatedGame, setAnnotatedGame] = useState<Game | null>(null);
  /** Increases when tags or comments change, so that lists follow. */
  const [revision, setRevision] = useState(0);

  const query = toGameQuery(state, tags, members, currentSteamAccountId);
  const results = useGames(gamesPath(familyId, query), revision, first);
  const { gameCount, matchCount } = results.page ?? first.page;
  const isFiltered =
    query.search !== '' || query.tagIds.length > 0 || query.unplayedByMe || query.annotated;
  const grouped = state.groupedByTag && tags.length > 0;
  const colors = useMemo(
    () =>
      new Map(
        members.map((member, index) => [
          member.steamAccountId,
          `var(--member-${index % MEMBER_COLORS})`,
        ]),
      ),
    [members],
  );
  const content = useRef<HTMLDivElement>(null);
  const unknownMembers = members.filter(isOwnershipUnknown);

  function search(text: string) {
    setSearchText(text);
    // The search field stays in reach far down the list, but its results start at the top.
    if (content.current && content.current.getBoundingClientRect().top < 0) {
      content.current.scrollIntoView();
    }
  }

  function toggleTag(tagId: string) {
    const { tagIds } = query;
    update({
      tagIds: tagIds.includes(tagId) ? tagIds.filter((id) => id !== tagId) : [...tagIds, tagId],
    });
  }

  function clearFilters() {
    setSearchText('');
    update({ search: '', tagIds: [], unplayedByMe: false, annotated: false });
  }

  function reloadGames() {
    setRevision((current) => current + 1);
  }

  async function setAssigned(appid: number, tagId: string, assigned: boolean) {
    await callApi(
      assigned ? 'PUT' : 'DELETE',
      `/families/${familyId}/tags/${tagId}/games/${appid}`,
    );
    setTaggedGame((current) => {
      if (current?.appid !== appid) return current;
      const others = current.tagIds.filter((id) => id !== tagId);
      return { ...current, tagIds: assigned ? [...others, tagId] : others };
    });
    reloadGames();
  }

  async function createTag(appid: number, name: string) {
    const tag = await callApi<Tag>('POST', `/families/${familyId}/tags`, { name });
    setTags((current) => [...current, tag].toSorted((a, b) => a.name.localeCompare(b.name)));
    await setAssigned(appid, tag.id, true);
  }

  const cardContext = {
    tags,
    members,
    colors,
    currentSteamAccountId,
    onEditTags: setTaggedGame,
    onEditComment: setAnnotatedGame,
  };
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
          <input
            type="search"
            className={`${ui.input} ${styles.search}`}
            placeholder="Find a game"
            aria-label="Find a game"
            maxLength={MAX_SEARCH_LENGTH}
            value={searchText}
            onChange={(event) => search(event.target.value)}
          />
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
              onlyAnnotated={query.annotated}
              onOnlyAnnotatedChange={(annotated) => update({ annotated })}
            />
            <LibraryDisplay
              matchCount={matchCount}
              gameCount={gameCount}
              isFiltered={isFiltered}
              onClearFilters={clearFilters}
              canGroup={tags.length > 0}
              grouped={grouped}
              onGroupedChange={(groupedByTag) => update({ groupedByTag })}
              sort={query.sort}
              onSortChange={(sort) => update({ sort })}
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

        {taggedGame && (
          <TagDialog
            game={taggedGame}
            tags={tags}
            onToggle={(tagId, assigned) => setAssigned(taggedGame.appid, tagId, assigned)}
            onCreate={(name) => createTag(taggedGame.appid, name)}
            onClose={() => setTaggedGame(null)}
          />
        )}
        {annotatedGame && (
          <CommentDialog
            familyId={familyId}
            game={annotatedGame}
            comment={annotatedGame.comments.find(
              (comment) => comment.author.steamAccountId === currentSteamAccountId,
            )}
            onChange={reloadGames}
            onClose={() => setAnnotatedGame(null)}
          />
        )}
      </div>
    </>
  );
}

function listNames(members: Member[]): string {
  return new Intl.ListFormat('en', { type: 'disjunction' }).format(members.map(memberName));
}
