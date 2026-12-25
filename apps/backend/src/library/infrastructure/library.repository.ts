import { Inject, Injectable } from '@nestjs/common';
import type { Game, Member, SortOrder } from '@steam-family/api-types';
import { type SQL, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../../database/database.provider.ts';

/** A member as stored, before anything is derived from it. */
export type MemberRecord = Omit<Member, 'libraryState'>;

export interface GameRecord extends Omit<Game, 'name'> {
  name: string | null;
}

interface LibraryQuery {
  sort: SortOrder;
  /** Only games that carry all of these tags. */
  tagIds: string[];
  appid?: number;
}

const ORDER_BY: Record<SortOrder, SQL> = {
  playtime_desc: sql`"playtimeForever" DESC, g.appid`,
  recent_playtime_desc: sql`"playtime2weeks" DESC NULLS LAST, "playtimeForever" DESC, g.appid`,
  playtime_asc: sql`"playtimeForever" ASC, g.appid`,
  name_asc: sql`lower(g.name) ASC NULLS LAST, g.appid`,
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

  /** One row per game that a current member owns or has played, according to their latest snapshot. */
  async listGames(familyId: string, query: LibraryQuery): Promise<GameRecord[]> {
    const conditions = [sql`true`];
    if (query.appid !== undefined) conditions.push(sql`sg.appid = ${query.appid}`);
    if (query.tagIds.length > 0) {
      const tagIds = sql.join(
        query.tagIds.map((tagId) => sql`${tagId}::uuid`),
        sql`, `,
      );
      conditions.push(sql`(
        SELECT count(*) FROM family_tag_games tg
        JOIN family_tags t ON t.id = tg.family_tag_id
        WHERE tg.appid = sg.appid AND t.family_id = ${familyId} AND t.id IN (${tagIds})
      ) = ${query.tagIds.length}`);
    }
    const { rows } = await this.db.execute<GameRecord & Record<string, unknown>>(sql`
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
        SELECT tg.appid, json_agg(t.id ORDER BY lower(t.name)) AS tag_ids
        FROM family_tags t
        JOIN family_tag_games tg ON tg.family_tag_id = t.id
        WHERE t.family_id = ${familyId}
        GROUP BY tg.appid
      )
      SELECT
        g.appid,
        g.name,
        g.icon_url AS "iconUrl",
        sum(sg.playtime_forever)::float8 AS "playtimeForever",
        sum(sg.playtime_2weeks)::float8 AS "playtime2weeks",
        json_agg(
          json_build_object(
            'steamAccountId', latest.steam_account_id,
            'playtimeForever', sg.playtime_forever,
            'playtime2weeks', sg.playtime_2weeks
          )
          ORDER BY sg.playtime_forever DESC, latest.steam_account_id
        ) AS playtimes,
        coalesce((SELECT tag_ids FROM tags_by_game WHERE appid = g.appid), '[]'::json) AS "tagIds"
      FROM latest_snapshots latest
      JOIN library_snapshot_games sg ON sg.snapshot_id = latest.snapshot_id
      JOIN games g ON g.appid = sg.appid
      WHERE ${sql.join(conditions, sql` AND `)}
      GROUP BY g.appid
      HAVING bool_or(sg.is_owned OR sg.playtime_forever > 0)
      ORDER BY ${ORDER_BY[query.sort]}
    `);
    return rows;
  }
}

function isoTimestamp(column: SQL): SQL {
  return sql`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}
