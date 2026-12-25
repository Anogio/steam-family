'use client';

import type { Game, GamePage, Member, SortOrder, Tag } from '@steam-family/api-types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import {
  type GameQuery,
  gamesPath,
  isOwnershipUnknown,
  isPlaytimeKnown,
  memberName,
} from '@/lib/library';
import { useDebounced } from '@/lib/use-debounced';
import { useGames } from '@/lib/use-games';
import { EmptyLibrary } from './empty-library';
import { GameGroup } from './game-group';
import { GameResults } from './game-results';
import styles from './library.module.css';
import { LibraryDisplay } from './library-display';
import { LibraryFilters } from './library-filters';
import { LibraryMembers } from './library-members';
import { TagDialog } from './tag-dialog';

const MEMBER_COLORS = 8;
/** Long enough to not search on every keystroke. */
const SEARCH_DELAY_MS = 250;

interface LibraryViewProps {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  firstPage: GamePage;
  initialTags: Tag[];
}

export function LibraryView({
  familyId,
  currentSteamAccountId,
  members,
  firstPage,
  initialTags,
}: LibraryViewProps) {
  const [tags, setTags] = useState(initialTags);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOrder>('playtime_desc');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [onlyUnplayed, setOnlyUnplayed] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [editedGame, setEditedGame] = useState<Game | null>(null);
  /** Increases when tags change, so that lists follow. */
  const [revision, setRevision] = useState(0);

  const canFilterUnplayed = members.some(
    (member) => member.steamAccountId === currentSteamAccountId && isPlaytimeKnown(member),
  );
  const query: GameQuery = {
    search: useDebounced(search.trim(), SEARCH_DELAY_MS),
    tagIds: selectedTagIds,
    unplayedByMe: onlyUnplayed && canFilterUnplayed,
    sort,
  };
  const results = useGames(gamesPath(familyId, query), revision, firstPage);
  const { gameCount, matchCount, longestPlaytime } = results.page ?? firstPage;
  const isFiltered = search.trim() !== '' || selectedTagIds.length > 0 || query.unplayedByMe;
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
  const unknownMembers = members.filter(isOwnershipUnknown);

  function toggleTag(tagId: string) {
    setSelectedTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  }

  function clearFilters() {
    setSearch('');
    setSelectedTagIds([]);
    setOnlyUnplayed(false);
  }

  async function setAssigned(appid: number, tagId: string, assigned: boolean) {
    await callApi(
      assigned ? 'PUT' : 'DELETE',
      `/families/${familyId}/tags/${tagId}/games/${appid}`,
    );
    setEditedGame((current) => {
      if (current?.appid !== appid) return current;
      const others = current.tagIds.filter((id) => id !== tagId);
      return { ...current, tagIds: assigned ? [...others, tagId] : others };
    });
    setRevision((current) => current + 1);
  }

  async function createTag(appid: number, name: string) {
    const tag = await callApi<Tag>('POST', `/families/${familyId}/tags`, { name });
    setTags((current) => [...current, tag].toSorted((a, b) => a.name.localeCompare(b.name)));
    await setAssigned(appid, tag.id, true);
  }

  const rowContext = { tags, members, colors, longestPlaytime, onEditTags: setEditedGame };
  const groups = [
    ...tags.map((tag) => ({
      key: tag.id,
      title: tag.name,
      query: { ...query, tagIds: [...new Set([...selectedTagIds, tag.id])] },
    })),
    { key: 'untagged', title: 'Untagged', query: { ...query, untagged: true } },
  ];

  return (
    <div className={styles.library}>
      <h1 className={ui.visuallyHidden}>Library</h1>
      <LibraryMembers members={members} colors={colors} />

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
            search={search}
            onSearchChange={setSearch}
            selectedTagIds={selectedTagIds}
            onToggleTag={toggleTag}
            onlyUnplayed={query.unplayedByMe}
            canFilterUnplayed={canFilterUnplayed}
            onOnlyUnplayedChange={setOnlyUnplayed}
          />
          <LibraryDisplay
            matchCount={matchCount}
            gameCount={gameCount}
            isFiltered={isFiltered}
            onClearFilters={clearFilters}
            canGroup={tags.length > 0}
            grouped={grouped}
            onGroupedChange={setGrouped}
            sort={sort}
            onSortChange={setSort}
          />

          {grouped ? (
            groups.map((group) => (
              <GameGroup
                key={group.key}
                title={group.title}
                path={gamesPath(familyId, group.query)}
                revision={revision}
                rowContext={rowContext}
              />
            ))
          ) : (
            <GameResults results={results} rowContext={rowContext} />
          )}
          {matchCount === 0 && !results.isOutdated && (
            <p>No games match. Try another name or fewer filters.</p>
          )}
        </>
      )}

      {editedGame && (
        <TagDialog
          game={editedGame}
          tags={tags}
          onToggle={(tagId, assigned) => setAssigned(editedGame.appid, tagId, assigned)}
          onCreate={(name) => createTag(editedGame.appid, name)}
          onClose={() => setEditedGame(null)}
        />
      )}
    </div>
  );
}

function listNames(members: Member[]): string {
  return new Intl.ListFormat('en', { type: 'disjunction' }).format(members.map(memberName));
}
