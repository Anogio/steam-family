import type { SortOrder } from '@steam-family/api-types';
import { z } from 'zod';
import { storableText } from '../../shared/validation.ts';

const SORT_ORDERS = {
  recent_playtime_desc: 'most played in the last 2 weeks, by all members together',
  playtime_desc: 'most played ever, by all members together',
  my_playtime_desc: 'most played ever by the user',
  grade_desc: 'best average grade from the members, then the games that nobody graded, by name',
  player_count_desc: 'played by the most members',
  added_desc: 'newest in the library',
} satisfies Record<SortOrder, string>;

/**
 * How a user can search the library. The Games page and the advisor both use it, and the
 * descriptions are for the advisor.
 */
export const gameSearchSchema = z.object({
  search: storableText()
    .pipe(z.string().trim().max(200, 'Search for 200 characters or fewer'))
    .default('')
    .describe('Part of the name of a game. Empty for all games.'),
  sort: z
    .enum(Object.keys(SORT_ORDERS) as [SortOrder, ...SortOrder[]], { error: 'Unknown sort order' })
    .default('recent_playtime_desc')
    .describe(
      Object.entries(SORT_ORDERS)
        .map(([sort, meaning]) => `${sort}: ${meaning}.`)
        .join(' '),
    ),
  tagIds: z.array(z.guid('Invalid tag identifier')).max(50, 'Too many tags').default([]),
  untagged: z.boolean().default(false).describe('Only games without any tag.'),
  unplayedByMe: z
    .boolean()
    .default(false)
    .describe('Only games that the user never played, whether or not they own them.'),
  ownedByMe: z.boolean().default(false).describe('Only games that the user owns.'),
  offset: z
    .int('Invalid offset')
    .min(0, 'Invalid offset')
    .max(2_147_483_647, 'Invalid offset')
    .default(0)
    .describe('How many matching games to skip, to see the next ones.'),
});

export type GameSearch = z.infer<typeof gameSearchSchema>;
