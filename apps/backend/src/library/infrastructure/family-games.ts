import { type SQL, sql } from 'drizzle-orm';

/**
 * What the library is made of: the games `g` that a current member owns or has played, each with
 * what is known of it on the account of that member, `ag`.
 */
export function familyGames(familyId: string): SQL {
  return sql`
    FROM family_memberships m
    JOIN account_games ag ON ag.steam_account_id = m.steam_account_id
    JOIN games g ON g.appid = ag.appid
    WHERE m.family_id = ${familyId} AND g.is_game
      AND (ag.status = 'owned' OR (ag.status = 'borrowed' AND ag.playtime_forever > 0))
  `;
}
