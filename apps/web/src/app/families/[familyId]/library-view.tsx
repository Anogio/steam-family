'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Avatar } from '@/components/avatar';
import ui from '@/components/ui.module.css';
import type { Game, Member, Tag } from '@/lib/api-types';
import { callApi } from '@/lib/client-api';
import { pluralize } from '@/lib/format';
import {
  describeLibrary,
  filterGames,
  groupByTag,
  isOwnershipUnknown,
  isPlaytimeKnown,
  memberName,
  type SortOrder,
} from '@/lib/library';
import { GameList } from './game-list';
import styles from './library.module.css';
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
  const [loadedGames, setLoadedGames] = useState(initialGames);
  // A background collection brings new games while the search and filters must stay as they are.
  if (loadedGames !== initialGames) {
    setLoadedGames(initialGames);
    setGames(initialGames);
    setTags(initialTags);
  }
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
  const isCollecting = members.some((member) => member.isCollecting);
  const unknownMembers = members.filter(
    (member) => isOwnershipUnknown(member) && !member.isCollecting,
  );
  const editedGame = games.find((game) => game.appid === editedAppid);

  function toggleFilter(tagId: string) {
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
      <ul className={styles.members} aria-label="Members">
        {members.map((member) => (
          <li
            key={member.steamAccountId}
            className={styles.member}
            style={{ '--member': colors.get(member.steamAccountId) } as React.CSSProperties}
          >
            <Avatar url={member.avatarUrl} name={memberName(member)} size={36} />
            <span className={styles.memberText}>
              <span className={styles.memberName}>{memberName(member)}</span>
              <span className={ui.hint}>{describeLibrary(member)}</span>
            </span>
          </li>
        ))}
      </ul>

      {unknownMembers.length > 0 && games.length > 0 && (
        <p className={styles.notice}>
          Games owned only by {listNames(unknownMembers)} are missing here, because we could not
          read {unknownMembers.length === 1 ? 'that library' : 'those libraries'}.{' '}
          <Link href={`/families/${familyId}/members`}>See members</Link>
        </p>
      )}

      {games.length === 0 ? (
        <EmptyLibrary
          familyId={familyId}
          isCollecting={isCollecting}
          hasUnknownMembers={unknownMembers.length > 0}
        />
      ) : (
        <>
          <div className={styles.filters}>
            <input
              type="search"
              className={`${ui.input} ${styles.search}`}
              placeholder="Find a game"
              aria-label="Find a game"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <fieldset className={styles.chips}>
              <legend className={ui.visuallyHidden}>Show only games that match all of these</legend>
              <button
                type="button"
                className={styles.chip}
                aria-pressed={unplayedBy !== null}
                disabled={!canFilterUnplayed}
                onClick={() => setOnlyUnplayed(!onlyUnplayed)}
              >
                Unplayed by me
              </button>
              {!canFilterUnplayed && <span className={ui.hint}>Your playtime is not shared</span>}
              {tags.length > 0 && <span className={styles.divider} aria-hidden="true" />}
              {tags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  className={styles.chip}
                  aria-pressed={selectedTagIds.includes(tag.id)}
                  onClick={() => toggleFilter(tag.id)}
                >
                  {tag.name}
                </button>
              ))}
            </fieldset>
          </div>

          <div className={styles.display}>
            <div className={styles.results}>
              <p className={styles.resultCount} aria-live="polite">
                {isFiltered
                  ? `${visibleGames.length} of ${pluralize(games.length, 'game')}`
                  : pluralize(games.length, 'game')}
              </p>
              {isFiltered && (
                <button
                  type="button"
                  className={styles.editTags}
                  aria-label="Clear search and filters"
                  onClick={clearFilters}
                >
                  Clear
                </button>
              )}
            </div>
            {tags.length > 0 && (
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={grouped}
                  onChange={(event) => setGrouped(event.target.checked)}
                />
                Group by tag
              </label>
            )}
            <select
              className={ui.input}
              aria-label="Sort by"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOrder)}
            >
              <option value="playtime_desc">Most played</option>
              <option value="recent_playtime_desc">Most played recently</option>
              <option value="playtime_asc">Least played</option>
              <option value="name_asc">Name</option>
            </select>
          </div>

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

interface EmptyLibraryProps {
  familyId: string;
  isCollecting: boolean;
  hasUnknownMembers: boolean;
}

function EmptyLibrary(props: EmptyLibraryProps) {
  if (props.isCollecting) {
    return (
      <div className={styles.empty} role="status">
        <h2>Collecting games from Steam…</h2>
        <p>They appear here as soon as they are ready.</p>
      </div>
    );
  }
  return (
    <div className={styles.empty}>
      <h2>No games to show yet</h2>
      <p>
        {props.hasUnknownMembers
          ? 'We could not read every library. Members can make their game details public in Steam’s privacy settings. We check again every day.'
          : 'None of the members own a game. Add another Steam account to fill the library.'}
      </p>
      <Link href={`/families/${props.familyId}/members`} className={`${ui.button} ${ui.primary}`}>
        Go to members
      </Link>
    </div>
  );
}

function listNames(members: Member[]): string {
  return new Intl.ListFormat('en', { type: 'disjunction' }).format(members.map(memberName));
}
