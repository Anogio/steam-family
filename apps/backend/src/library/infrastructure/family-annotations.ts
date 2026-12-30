import { type SQL, sql } from 'drizzle-orm';
import { COMMENT_JSON, COMMENTS_WITH_AUTHOR } from '../../comments/comment-json.ts';

/** What a family says about games, in the library or not: `tags_by_game` and `comments_by_game`. */
export function familyAnnotations(familyId: string): SQL {
  return sql`
    tags_by_game AS (
      SELECT tg.appid, array_agg(t.id ORDER BY lower(t.name)) AS tag_ids
      FROM family_tags t
      JOIN family_tag_games tg ON tg.family_tag_id = t.id
      WHERE t.family_id = ${familyId}
      GROUP BY tg.appid
    ),
    comments_by_game AS (
      SELECT c.appid, json_agg(${COMMENT_JSON} ORDER BY c.created_at DESC, c.id) AS comments
      FROM ${COMMENTS_WITH_AUTHOR}
      WHERE c.family_id = ${familyId}
      GROUP BY c.appid
    )
  `;
}

/** The `"tagIds"` and `comments` of the game `appid`, as the API returns them. */
export function gameAnnotations(appid: SQL): SQL {
  return sql`
    coalesce((SELECT tag_ids FROM tags_by_game WHERE tags_by_game.appid = ${appid}), '{}')
      AS "tagIds",
    coalesce((SELECT comments FROM comments_by_game WHERE comments_by_game.appid = ${appid}), '[]')
      AS comments
  `;
}
