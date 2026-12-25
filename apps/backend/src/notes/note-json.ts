import { sql } from 'drizzle-orm';
import { isoTimestamp } from '../database/sql.ts';
import { ACCOUNT_JSON } from '../steam/infrastructure/account-json.ts';

/** The tables that `NOTE_JSON` reads. */
export const NOTES_WITH_AUTHOR = sql`
  game_notes n
  JOIN steam_accounts account ON account.id = n.author_steam_account_id
  LEFT JOIN steam_profile_cache profile ON profile.steam_account_id = account.id
`;

/** One `Note`, as the API returns it. */
export const NOTE_JSON = sql`json_build_object(
  'id', n.id,
  'author', ${ACCOUNT_JSON},
  'text', n.text,
  'thumbsUp', n.thumbs_up,
  'createdAt', ${isoTimestamp(sql`n.created_at`)}
)`;
