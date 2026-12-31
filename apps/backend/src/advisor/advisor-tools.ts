import { Injectable, Logger } from '@nestjs/common';
import type { Game, GameReviews } from '@steam-family/api-types';
import { tool } from 'ai';
import { z } from 'zod';
import { gameSearchSchema } from '../library/application/game-search.ts';
import { GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { AppError, describeError } from '../shared/errors.ts';
import { appidSchema } from '../shared/validation.ts';
import { SteamApiError, SteamGateway } from '../steam/application/steam-gateway.ts';
import { GetFamilyWishlist } from '../wishlist/get-family-wishlist.ts';
import { ADVISOR_LIMITS } from './advisor-limits.ts';
import { type DescriptionContext, describeGame, describeWishlistGame } from './describe-games.ts';

const { gamesPerToolCall, gamesPerDetailsCall, toolCallsPerQuestion } = ADVISOR_LIMITS;

const searchGamesInput = gameSearchSchema.omit({ tagIds: true }).extend({
  tags: z
    .array(z.string())
    .max(50)
    .default([])
    .describe('Names of tags of the family. Only games that carry all of them.'),
});
const wishlistInput = gameSearchSchema.pick({ offset: true });
const detailsInput = z.object({
  appids: z
    .array(appidSchema)
    .min(1)
    .max(gamesPerDetailsCall)
    .describe('The games to look up, by appid.'),
});

/** What the advisor can look at. Nothing here may change any data. */
@Injectable()
export class AdvisorTools {
  private readonly logger = new Logger('Advisor');

  constructor(
    private readonly library: GetFamilyLibrary,
    private readonly wishlist: GetFamilyWishlist,
    private readonly steam: SteamGateway,
  ) {}

  /** For one question. The model never chooses the family or the user. */
  create(familyId: string, context: DescriptionContext) {
    let callCount = 0;
    const run = async <T>(look: () => Promise<T>): Promise<T | { error: string }> => {
      callCount += 1;
      if (callCount > toolCallsPerQuestion) {
        return { error: 'No calls left for this question. Answer with what you know.' };
      }
      try {
        return await look();
      } catch (error) {
        if (error instanceof AppError) return { error: error.message };
        this.logger.warn({ event: 'advisor_tool_failed', reason: describeError(error) });
        return { error: 'This is not available right now.' };
      }
    };

    return {
      searchGames: tool({
        description: `Search the library of the family: every game that a member owns or has played, with who played it and for how long, grades, comments, tags and Steam's reviews. Returns up to ${gamesPerToolCall} games at a time.`,
        inputSchema: searchGamesInput,
        execute: (input) => run(() => this.searchGames(familyId, input, context)),
      }),
      listWishlist: tool({
        description: `List the Steam wishlist of the user: first the games that are in the library of the family already, then the others with their price, the biggest discounts first. Returns up to ${gamesPerToolCall} games at a time.`,
        inputSchema: wishlistInput,
        execute: ({ offset }) => run(() => this.listWishlist(familyId, offset, context)),
      }),
      getSteamDetails: tool({
        description: `Read what the Steam store says about up to ${gamesPerDetailsCall} games: a summary, genres and moods as voted by players, play modes such as co-op, controller and Steam Deck support, and whether the game can be borrowed through Steam Families.`,
        inputSchema: detailsInput,
        execute: ({ appids }) => run(() => this.getSteamDetails(appids)),
      }),
    };
  }

  private async searchGames(
    familyId: string,
    { tags, ...search }: z.infer<typeof searchGamesInput>,
    context: DescriptionContext,
  ) {
    const tagIds = tags.map((name) => {
      const tag = context.tags.find((one) => one.name.toLowerCase() === name.toLowerCase());
      if (!tag) throw new AppError(400, 'UNKNOWN_TAG', `The family has no tag named "${name}"`);
      return tag.id;
    });
    const { games, matchCount } = await this.library.searchGames(
      familyId,
      context.steamAccountId,
      { ...search, tagIds },
      gamesPerToolCall,
    );
    return { matchCount, games: await this.describe(games, context) };
  }

  private async listWishlist(familyId: string, offset: number, context: DescriptionContext) {
    const { isPrivate, games, libraryGames } = await this.wishlist.forMember(
      familyId,
      context.steamAccountId,
    );
    if (isPrivate) return { error: 'The user hides their wishlist on Steam.' };
    const end = offset + gamesPerToolCall;
    const otherOffset = Math.max(offset - libraryGames.length, 0);
    return {
      matchCount: libraryGames.length + games.length,
      games: [
        ...(await this.describe(libraryGames.slice(offset, end), context)),
        ...games
          .slice(otherOffset, Math.max(end - libraryGames.length, 0))
          .map((game) => describeWishlistGame(game, context)),
      ],
    };
  }

  private async getSteamDetails(appids: number[]) {
    const games = await this.steam.getStoreDescriptions([...new Set(appids)]);
    return {
      games,
      notInTheStore: appids.filter((appid) => !games.some((game) => game.appid === appid)),
    };
  }

  private async describe(games: Game[], context: DescriptionContext) {
    const reviews = await this.findReviews(games.map((game) => game.appid));
    return games.map((game) => describeGame(game, reviews.get(game.appid), context));
  }

  /** Games are worth showing without them. */
  private async findReviews(appids: number[]): Promise<Map<number, GameReviews>> {
    if (appids.length === 0) return new Map();
    try {
      const reviews = await this.steam.getReviews(appids);
      return new Map(reviews.map((review) => [review.appid, review]));
    } catch (error) {
      if (error instanceof SteamApiError) return new Map();
      throw error;
    }
  }
}
