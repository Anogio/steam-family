import { Inject, Injectable } from '@nestjs/common';
import type { GamePage, Member, SortOrder } from '@steam-family/api-types';
import { type SQL, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../../database/database.provider.ts';
import { isoTimestamp } from '../../database/sql.ts';
import { NOTE_JSON, NOTES_WITH_AUTHOR } from '../../notes/note-json.ts';

/** A member as stored, before anything is derived from it. */
export type MemberRecord = Omit<Member, 'libraryState'>;

const PAGE_SIZE = 100;

export interface GameFilter {
  search?: string;
  /** Only games that carry all of these tags. */
  tagIds?: string[];
  /** Only games without any tag. */
  untagged?: boolean;
  /** Only games that this member never played, whether or not they own them. */
  unplayedBy?: string;
  /** Only games that someone in the family wrote a note about. */
  annotated?: boolean;
  appid?: number;
}

export interface GameQuery extends GameFilter {
  sort: SortOrder;
  /** How many matching games to skip. */
  offset: number;
}

const BY_NAME = sql`name COLLATE "natural_order", appid`;

const ORDER_BY: Record<SortOrder, SQL> = {
  playtime_desc: sql`"playtimeForever" DESC, ${BY_NAME}`,
  recent_playtime_desc: sql`coalesce("playtime2weeks", 0) DESC, "playtimeForever" DESC, ${BY_NAME}`,
  playtime_asc: sql`"playtimeForever", ${BY_NAME}`,
  name_asc: BY_NAME,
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
        CASE WHEN s.id IS NOT NULL THEN json_build_object(
          'collectedAt', ${isoTimestamp(sql`s.collected_at`)},
          'gameCount', totals.game_count,
          'reportsPlaytime', totals.reports_playtime
        ) END AS "snapshot"
      FROM family_memberships m
      JOIN steam_accounts a ON a.id = m.steam_account_id
      LEFT JOIN steam_profile_cache p ON p.steam_account_id = a.id
      LEFT JOIN LATERAL (
        SELECT id, collected_at
        FROM library_snapshots
        WHERE steam_account_id = a.id
        ORDER BY snapshot_date DESC
        LIMIT 1
      ) s ON true
      LEFT JOIN LATERAL (
        SELECT
          count(*) FILTER (WHERE is_owned) AS game_count,
          coalesce(bool_or(playtime_forever > 0), false) AS reports_playtime
        FROM library_snapshot_games
        WHERE snapshot_id = s.id
      ) totals ON true
      WHERE m.family_id = ${familyId}
      ORDER BY m.joined_at, m.id
    `);
    return rows;
  }

  /** The library holds the games that a current member owns or has played, by latest snapshot. */
  async findGames(familyId: string, { sort, offset, ...filter }: GameQuery): Promise<GamePage> {
    const { rows } = await this.db.execute<GamePage & Record<string, unknown>>(sql`
      WITH latest_snapshots AS (
        SELECT m.steam_account_id, s.id AS snapshot_id
        FROM family_memberships m
        CROSS JOIN LATERAL (
          SELECT id
          FROM library_snapshots
          WHERE steam_account_id = m.steam_account_id
          ORDER BY snapshot_date DESC
          LIMIT 1
        ) s
        WHERE m.family_id = ${familyId}
      ),
      tags_by_game AS (
        SELECT tg.appid, array_agg(t.id ORDER BY lower(t.name)) AS tag_ids
        FROM family_tags t
        JOIN family_tag_games tg ON tg.family_tag_id = t.id
        WHERE t.family_id = ${familyId}
        GROUP BY tg.appid
      ),
      notes_by_game AS (
        SELECT n.appid, json_agg(${NOTE_JSON} ORDER BY n.created_at DESC, n.id) AS notes
        FROM ${NOTES_WITH_AUTHOR}
        WHERE n.family_id = ${familyId}
        GROUP BY n.appid
      ),
      library AS (
        SELECT
          g.appid,
          coalesce(g.name, 'App ' || g.appid) AS name,
          g.icon_url AS "iconUrl",
          sum(sg.playtime_forever) AS "playtimeForever",
          sum(sg.playtime_2weeks) AS "playtime2weeks",
          json_agg(
            json_build_object(
              'steamAccountId', latest.steam_account_id,
              'playtimeForever', sg.playtime_forever,
              'playtime2weeks', sg.playtime_2weeks
            )
            ORDER BY sg.playtime_forever DESC, latest.steam_account_id
          ) AS playtimes,
          coalesce((SELECT tag_ids FROM tags_by_game WHERE appid = g.appid), '{}') AS "tagIds",
          coalesce((SELECT notes FROM notes_by_game WHERE appid = g.appid), '[]') AS notes,
          array_agg(latest.steam_account_id) FILTER (WHERE sg.playtime_forever > 0) AS played_by
        FROM latest_snapshots latest
        JOIN library_snapshot_games sg ON sg.snapshot_id = latest.snapshot_id
        JOIN games g ON g.appid = sg.appid
        GROUP BY g.appid
        HAVING bool_or(sg.is_owned OR sg.playtime_forever > 0)
      ),
      matches AS (
        SELECT appid, name, "iconUrl", "playtimeForever", "playtime2weeks", playtimes, "tagIds",
          notes
        FROM library
        WHERE ${sql.join(filterConditions(filter), sql` AND `)}
      ),
      page AS (
        SELECT *, row_number() OVER (ORDER BY ${ORDER_BY[sort]}) AS position
        FROM matches
        ORDER BY position
        LIMIT ${PAGE_SIZE} OFFSET ${offset}
      )
      SELECT
        (SELECT coalesce(json_agg(to_jsonb(page) - 'position' ORDER BY position), '[]') FROM page)
          AS games,
        (SELECT count(*)::int FROM matches) AS "matchCount",
        (SELECT count(*)::int FROM library) AS "gameCount",
        (SELECT coalesce(max("playtimeForever"), 0)::int FROM library) AS "longestPlaytime"
    `);
    const [page] = rows;
    if (!page) throw new Error('The library query returned no row');
    return page;
  }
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
  if (filter.annotated) conditions.push(sql`json_array_length(notes) > 0`);
  if (filter.unplayedBy !== undefined) {
    conditions.push(sql`${filter.unplayedBy}::uuid <> ALL (coalesce(played_by, '{}'))`);
  }
  if (filter.appid !== undefined) conditions.push(sql`appid = ${filter.appid}`);
  return conditions;
}
