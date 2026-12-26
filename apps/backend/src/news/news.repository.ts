import { Inject, Injectable } from '@nestjs/common';
import type { NewsItem, NewsPage } from '@steam-family/api-types';
import { sql } from 'drizzle-orm';
import { COMMENT_JSON, COMMENTS_WITH_AUTHOR } from '../comments/comment-json.ts';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { isoTimestamp } from '../database/sql.ts';
import { familyAdditions } from '../library/infrastructure/family-additions.ts';
import { ACCOUNT_JSON } from '../steam/infrastructure/account-json.ts';

type NewsItems = Omit<NewsPage, 'games'>;

const PAGE_SIZE = 20;

const GAME_JSON = sql`json_build_object(
  'appid', g.appid,
  'name', coalesce(g.name, 'App ' || g.appid),
  'iconUrl', g.icon_url,
  'coverUrl', g.cover_url
)`;

@Injectable()
export class NewsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Newest first. The games that a member added on the same UTC day make one item. */
  async list(familyId: string, offset: number, kind?: NewsItem['kind']): Promise<NewsItems> {
    const { rows } = await this.db.execute<NewsItems & Record<string, unknown>>(sql`
      WITH additions AS (${familyAdditions(familyId)}),
      items AS (
        SELECT
          c.id::text AS id,
          c.created_at AS date,
          json_build_object('kind', 'comment', 'comment', ${COMMENT_JSON}, 'game', ${GAME_JSON}) AS content
        FROM ${COMMENTS_WITH_AUTHOR}
        JOIN games g ON g.appid = c.appid
        WHERE c.family_id = ${familyId}
        UNION ALL
        SELECT
          account.id || '/' || (a.added_at AT TIME ZONE 'UTC')::date,
          max(a.added_at),
          json_build_object(
            'kind', 'games_added',
            'member', ${ACCOUNT_JSON},
            'appids', json_agg(g.appid ORDER BY g.name COLLATE "natural_order", g.appid)
          )
        FROM additions a
        JOIN games g ON g.appid = a.appid
        JOIN steam_accounts account ON account.id = a.steam_account_id
        LEFT JOIN steam_profile_cache profile ON profile.steam_account_id = account.id
        GROUP BY account.id, profile.steam_account_id, (a.added_at AT TIME ZONE 'UTC')::date
      ),
      matches AS (
        SELECT * FROM items ${kind ? sql`WHERE content ->> 'kind' = ${kind}` : sql``}
      ),
      page AS (
        SELECT *, row_number() OVER (ORDER BY date DESC, id) AS position
        FROM matches
        ORDER BY position
        LIMIT ${PAGE_SIZE} OFFSET ${offset}
      )
      SELECT
        (
          SELECT coalesce(
            json_agg(
              content::jsonb || jsonb_build_object('id', id, 'date', ${isoTimestamp(sql`date`)})
              ORDER BY position
            ),
            '[]'
          )
          FROM page
        ) AS items,
        (SELECT count(*)::int FROM matches) AS "itemCount"
    `);
    const [page] = rows;
    if (!page) throw new Error('The news query returned no row');
    return page;
  }
}
