import { Inject, Injectable } from '@nestjs/common';
import type { GamePage, Member, SortOrder } from '@steam-family/api-types';
import { type SQL, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../../database/database.provider.ts';
import { isoTimestamp } from '../../database/sql.ts';
import { familyAdditions } from './family-additions.ts';
import { familyAnnotations, gameAnnotations } from './family-annotations.ts';
import { familyGames } from './family-games.ts';

/** A member as stored, before anything is derived from it. */
export type MemberRecord = Omit<Member, 'libraryState'>;

const PAGE_SIZE = 100;
const LOWEST_RECOMMENDED_GRADE = 6;

export interface GameFilter {
  search?: string;
  /** Only games that carry all of these tags. */
  tagIds?: string[];
  /** Only games without any tag. */
  untagged?: boolean;
  /** Only games that this member never played, whether or not they own them. */
  unplayedBy?: string;
  /** Only games that this member owns, and not those that they only borrowed. */
  ownedBy?: string;
  /** Only games that the family commented on, unless it graded them below 6 on average. */
  recommended?: boolean;
  /** Only these games. */
  appids?: number[];
}

type FamilySortOrder = Exclude<SortOrder, 'my_playtime_desc'>;

export interface GameQuery extends GameFilter {
  /** `playedBy` puts what this member played most first. A seed always gives the same random order. */
  sort: FamilySortOrder | { playedBy: string } | { seed: number };
  /** How many matching games to skip. */
  offset: number;
  limit?: number;
}

const BY_NAME = sql`name COLLATE "natural_order", appid`;

/** `NULL` without any grade. */
const AVERAGE_GRADE = sql`
  (SELECT avg((comment ->> 'grade')::int) FROM json_array_elements(comments) AS comment)`;

const ORDER_BY: Record<FamilySortOrder, SQL> = {
  playtime_desc: sql`"playtimeForever" DESC, ${BY_NAME}`,
  recent_playtime_desc: sql`coalesce("playtime2weeks", 0) DESC, "playtimeForever" DESC, ${BY_NAME}`,
  // Among equal averages, the one that more members agree on comes first. Comments without a grade
  // still put a game before those that nobody wrote about.
  grade_desc: sql`
    ${AVERAGE_GRADE} DESC NULLS LAST,
    (SELECT count(comment ->> 'grade') FROM json_array_elements(comments) AS comment) DESC,
    json_array_length(comments) DESC,
    ${BY_NAME}`,
  added_desc: sql`"addedAt" DESC NULLS LAST, ${BY_NAME}`,
  player_count_desc: sql`
    (SELECT count(*) FROM json_array_elements(playtimes) AS playtime
      WHERE (playtime ->> 'playtimeForever')::int > 0) DESC,
    "playtimeForever" DESC,
    ${BY_NAME}`,
};

@Injectable()
export class LibraryRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async listMembers(familyId: string): Promise<MemberRecord[]> {
    const { rows } = await this.db.execute<MemberRecord & Record<string, unknown>>(sql`
      SELECT
        a.id AS "steamAccountId",
        a.steam_id64 AS "steamId64",
        p.display_name AS "displayName",
        p.avatar_url AS "avatarUrl",
        p.profile_url AS "profileUrl",
        a.last_sync_status AS "lastSyncStatus",
        CASE WHEN a.library_collected_at IS NOT NULL THEN json_build_object(
          'collectedAt', ${isoTimestamp(sql`a.library_collected_at`)},
          'gameCount', totals.game_count,
          'reportsPlaytime', totals.reports_playtime
        ) END AS "library"
      FROM family_memberships m
      JOIN steam_accounts a ON a.id = m.steam_account_id
      LEFT JOIN steam_profile_cache p ON p.steam_account_id = a.id
      CROSS JOIN LATERAL (
        SELECT
          count(*) FILTER (WHERE status = 'owned') AS game_count,
          coalesce(bool_or(playtime_forever > 0), false) AS reports_playtime
        FROM account_games
        JOIN games USING (appid)
        WHERE steam_account_id = a.id AND status <> 'removed' AND is_game
      ) totals
      WHERE m.family_id = ${familyId}
      ORDER BY m.joined_at, m.id
    `);
    return rows;
  }

  async findGames(
    familyId: string,
    { sort, offset, limit = PAGE_SIZE, ...filter }: GameQuery,
  ): Promise<GamePage> {
    const { rows } = await this.db.execute<GamePage & Record<string, unknown>>(sql`
      WITH additions AS (${familyAdditions(familyId)}),
      ${familyAnnotations(familyId)},
      library AS (
        SELECT
          g.appid,
          coalesce(g.name, 'App ' || g.appid) AS name,
          g.icon_url AS "iconUrl",
          g.cover_url AS "coverUrl",
          g.release_date AS "releaseDate",
          g.installed_size AS "installedSize",
          sum(ag.playtime_forever) AS "playtimeForever",
          sum(ag.playtime_2weeks) AS "playtime2weeks",
          json_agg(
            json_build_object(
              'steamAccountId', ag.steam_account_id,
              'playtimeForever', ag.playtime_forever,
              'playtime2weeks', ag.playtime_2weeks
            )
            ORDER BY ag.playtime_forever DESC, ag.steam_account_id
          ) AS playtimes,
          ${gameAnnotations(sql`g.appid`)},
          (SELECT ${isoTimestamp(sql`added_at`)} FROM additions WHERE appid = g.appid)
            AS "addedAt",
          array_agg(ag.steam_account_id) FILTER (WHERE ag.playtime_forever > 0) AS played_by,
          array_agg(ag.steam_account_id) FILTER (WHERE ag.status = 'owned') AS owned_by
        ${familyGames(familyId)}
        GROUP BY g.appid
      ),
      matches AS (
        SELECT appid, name, "iconUrl", "coverUrl", "releaseDate", "installedSize", "playtimeForever",
          "playtime2weeks", playtimes, "tagIds", comments, "addedAt"
        FROM library
        WHERE ${sql.join(filterConditions(filter), sql` AND `)}
      ),
      page AS (
        SELECT *, row_number() OVER (ORDER BY ${orderBy(sort)}) AS position
        FROM matches
        ORDER BY position
        LIMIT ${limit} OFFSET ${offset}
      )
      SELECT
        (SELECT coalesce(json_agg(to_jsonb(page) - 'position' ORDER BY position), '[]') FROM page)
          AS games,
        (SELECT count(*)::int FROM matches) AS "matchCount",
        (SELECT count(*)::int FROM library) AS "gameCount"
    `);
    const [page] = rows;
    if (!page) throw new Error('The library query returned no row');
    return page;
  }
}

function orderBy(sort: GameQuery['sort']): SQL {
  if (typeof sort === 'string') return ORDER_BY[sort];
  if ('playedBy' in sort) {
    return sql`
      coalesce((SELECT (playtime ->> 'playtimeForever')::int
        FROM json_array_elements(playtimes) AS playtime
        WHERE playtime ->> 'steamAccountId' = ${sort.playedBy}), 0) DESC,
      ${ORDER_BY.playtime_desc}`;
  }
  return sql`md5(appid || ':' || ${sort.seed}::text), appid`;
}

function filterConditions(filter: GameFilter): SQL[] {
  const conditions = [sql`true`];
  if (filter.search) {
    conditions.push(sql`strpos(lower(name), lower(${filter.search})) > 0`);
  }
  if (filter.tagIds?.length) {
    const tagIds = sql.join(
      filter.tagIds.map((tagId) => sql`${tagId}::uuid`),
      sql`, `,
    );
    conditions.push(sql`"tagIds" @> ARRAY[${tagIds}]`);
  }
  if (filter.untagged) conditions.push(sql`cardinality("tagIds") = 0`);
  if (filter.unplayedBy !== undefined) {
    conditions.push(sql`${filter.unplayedBy}::uuid <> ALL (coalesce(played_by, '{}'))`);
  }
  if (filter.ownedBy !== undefined) {
    conditions.push(sql`${filter.ownedBy}::uuid = ANY (owned_by)`);
  }
  if (filter.recommended) {
    conditions.push(sql`json_array_length(comments) > 0`);
    conditions.push(sql`coalesce(${AVERAGE_GRADE} >= ${LOWEST_RECOMMENDED_GRADE}, true)`);
  }
  if (filter.appids) {
    const appids = sql.join(
      filter.appids.map((appid) => sql`${appid}`),
      sql`, `,
    );
    conditions.push(sql`appid IN (${appids})`);
  }
  return conditions;
}
