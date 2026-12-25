import { sql } from 'drizzle-orm';
import { isoTimestamp } from '../database/sql.ts';
import { ACCOUNT_JSON } from '../steam/infrastructure/account-json.ts';

/** The tables that `COMMENT_JSON` reads. */
export const COMMENTS_WITH_AUTHOR = sql`
  game_comments c
  JOIN steam_accounts account ON account.id = c.author_steam_account_id
  LEFT JOIN steam_profile_cache profile ON profile.steam_account_id = account.id
`;

/** One `Comment`, as the API returns it. */
export const COMMENT_JSON = sql`json_build_object(
  'id', c.id,
  'author', ${ACCOUNT_JSON},
  'text', c.text,
  'grade', c.grade,
  'createdAt', ${isoTimestamp(sql`c.created_at`)}
)`;
