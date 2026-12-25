'use client';

import type { Game, Member, SortOrder, Tag } from '@steam-family/api-types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { pluralize } from '@/lib/format';
import {
  filterGames,
  groupByTag,
  isOwnershipUnknown,
  isPlaytimeKnown,
  memberName,
} from '@/lib/library';
import { EmptyLibrary } from './empty-library';
import { GameList } from './game-list';
import styles from './library.module.css';
import { LibraryDisplay } from './library-display';
import { LibraryFilters } from './library-filters';
import { LibraryMembers } from './library-members';
import { TagDialog } from './tag-dialog';

const MEMBER_COLORS = 8;

interface LibraryViewProps {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  initialGames: Game[];
  initialTags: Tag[];
}

export function LibraryView({
  familyId,
  currentSteamAccountId,
  members,
  initialGames,
  initialTags,
}: LibraryViewProps) {
  const [games, setGames] = useState(initialGames);
  const [tags, setTags] = useState(initialTags);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOrder>('playtime_desc');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [onlyUnplayed, setOnlyUnplayed] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [editedAppid, setEditedAppid] = useState<number | null>(null);

  const canFilterUnplayed = members.some(
    (member) => member.steamAccountId === currentSteamAccountId && isPlaytimeKnown(member),
  );
  const unplayedBy = onlyUnplayed && canFilterUnplayed ? currentSteamAccountId : null;
  const visibleGames = useMemo(
    () => filterGames(games, { search, tagIds: selectedTagIds, unplayedBy, sort }),
    [games, search, selectedTagIds, unplayedBy, sort],
  );
  const isFiltered = search.trim() !== '' || selectedTagIds.length > 0 || unplayedBy !== null;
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
  const longestPlaytime = Math.max(1, ...games.map((game) => game.playtimeForever));
  const unknownMembers = members.filter(isOwnershipUnknown);
  const editedGame = games.find((game) => game.appid === editedAppid);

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
    setGames((current) =>
      current.map((game) => {
        if (game.appid !== appid) return game;
        const others = game.tagIds.filter((id) => id !== tagId);
        return { ...game, tagIds: assigned ? [...others, tagId] : others };
      }),
    );
  }

  async function createTag(appid: number, name: string) {
    const tag = await callApi<Tag>('POST', `/families/${familyId}/tags`, { name });
    setTags((current) => [...current, tag].toSorted((a, b) => a.name.localeCompare(b.name)));
    await setAssigned(appid, tag.id, true);
  }

  const listProps = {
    tags,
    members,
    colors,
    longestPlaytime,
    onEditTags: setEditedAppid,
  };
  const filterKey = JSON.stringify([search, sort, selectedTagIds, unplayedBy]);

  return (
    <div className={styles.library}>
      <h1 className={ui.visuallyHidden}>Library</h1>
      <LibraryMembers members={members} colors={colors} />

      {unknownMembers.length > 0 && games.length > 0 && (
        <p className={styles.notice}>
          Games owned only by {listNames(unknownMembers)} are missing here, because we could not
          read {unknownMembers.length === 1 ? 'that library' : 'those libraries'}.{' '}
          <Link href={`/families/${familyId}/members`}>See members</Link>
        </p>
      )}

      {games.length === 0 ? (
        <EmptyLibrary familyId={familyId} hasUnknownMembers={unknownMembers.length > 0} />
      ) : (
        <>
          <LibraryFilters
            tags={tags}
            search={search}
            onSearchChange={setSearch}
            selectedTagIds={selectedTagIds}
            onToggleTag={toggleTag}
            onlyUnplayed={unplayedBy !== null}
            canFilterUnplayed={canFilterUnplayed}
            onOnlyUnplayedChange={setOnlyUnplayed}
          />
          <LibraryDisplay
            visibleCount={visibleGames.length}
            totalCount={games.length}
            isFiltered={isFiltered}
            onClearFilters={clearFilters}
            canGroup={tags.length > 0}
            grouped={grouped}
            onGroupedChange={setGrouped}
            sort={sort}
            onSortChange={setSort}
          />

          {grouped ? (
            groupByTag(visibleGames, tags).map((group) => (
              <section key={`${group.key}${filterKey}`} className={styles.group}>
                <h2 className={styles.groupTitle}>
                  {group.title}
                  <span className={styles.count}>{pluralize(group.games.length, 'game')}</span>
                </h2>
                <GameList games={group.games} {...listProps} />
              </section>
            ))
          ) : (
            <GameList key={filterKey} games={visibleGames} {...listProps} />
          )}
          {visibleGames.length === 0 && <p>No games match. Try another name or fewer filters.</p>}
        </>
      )}

      {editedGame && (
        <TagDialog
          game={editedGame}
          tags={tags}
          onToggle={(tagId, assigned) => setAssigned(editedGame.appid, tagId, assigned)}
          onCreate={(name) => createTag(editedGame.appid, name)}
          onClose={() => setEditedAppid(null)}
        />
      )}
    </div>
  );
}

function listNames(members: Member[]): string {
  return new Intl.ListFormat('en', { type: 'disjunction' }).format(members.map(memberName));
}
