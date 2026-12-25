import { sql } from 'drizzle-orm';
import { isoTimestamp } from '../database/sql.ts';

/** The tables that `NOTE_JSON` reads. */
export const NOTES_WITH_AUTHOR = sql`
  game_notes n
  JOIN steam_accounts author ON author.id = n.author_steam_account_id
  LEFT JOIN steam_profile_cache author_profile ON author_profile.steam_account_id = author.id
`;

/** One `Note`, as the API returns it. */
export const NOTE_JSON = sql`json_build_object(
  'id', n.id,
  'author', json_build_object(
    'steamAccountId', author.id,
    'steamId64', author.steam_id64,
    'displayName', author_profile.display_name,
    'avatarUrl', author_profile.avatar_url
  ),
  'text', n.text,
  'thumbsUp', n.thumbs_up,
  'createdAt', ${isoTimestamp(sql`n.created_at`)}
)`;
