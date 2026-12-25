import { type SQL, sql } from 'drizzle-orm';

/**
 * The games that are new to a family: every current member who owns or owned one got it after
 * joining. The first of them is the one who added it.
 */
export function familyAdditions(familyId: string): SQL {
  return sql`
    SELECT
      ag.appid,
      min(ag.added_at) AS added_at,
      (array_agg(ag.steam_account_id ORDER BY ag.added_at, ag.steam_account_id))[1]
        AS steam_account_id
    FROM family_memberships m
    JOIN account_games ag ON ag.steam_account_id = m.steam_account_id
    JOIN games g ON g.appid = ag.appid AND g.is_game
    WHERE m.family_id = ${familyId} AND ag.status <> 'borrowed'
    GROUP BY ag.appid
    HAVING bool_and(coalesce(ag.added_at > m.joined_at, false)) AND bool_or(ag.status = 'owned')
  `;
}
