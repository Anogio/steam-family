import { sql } from 'drizzle-orm';

/** One `AccountSummary`, read from `steam_accounts account` and `steam_profile_cache profile`. */
export const ACCOUNT_JSON = sql`json_build_object(
  'steamAccountId', account.id,
  'steamId64', account.steam_id64,
  'displayName', profile.display_name,
  'avatarUrl', profile.avatar_url
)`;
