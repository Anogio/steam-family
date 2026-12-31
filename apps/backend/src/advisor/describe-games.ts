import type {
  FamilyGame,
  Game,
  GameReviews,
  Member,
  Tag,
  WishlistGame,
} from '@steam-family/api-types';
import { ADVISOR_LIMITS } from './advisor-limits.ts';

export interface DescriptionContext {
  members: Member[];
  tags: Tag[];
  steamAccountId: string;
}

/** How the advisor calls a member. */
export function describeMember(members: Member[], currentSteamAccountId: string) {
  return (steamAccountId: string): string => {
    const member = members.find((candidate) => candidate.steamAccountId === steamAccountId);
    const name = member?.displayName ?? member?.steamId64 ?? 'Former member';
    return steamAccountId === currentSteamAccountId ? `You (${name})` : name;
  };
}

/** A game of the library as on its card, without what only matters on a screen. */
export function describeGame(
  game: Game,
  reviews: GameReviews | undefined,
  context: DescriptionContext,
) {
  const nameOf = describeMember(context.members, context.steamAccountId);
  return {
    ...describeFamilyGame(game, reviews, context),
    inLibrary: true,
    addedOn: game.addedAt?.slice(0, 10),
    installedGigabytes:
      game.installedSize === null ? undefined : round(game.installedSize / 1024 ** 3),
    /** Those who own it, or played it without owning it. */
    members: game.playtimes.map(({ steamAccountId, playtimeForever, playtime2weeks }) => {
      const member = context.members.find((one) => one.steamAccountId === steamAccountId);
      const name = nameOf(steamAccountId);
      if (!member?.library?.reportsPlaytime) return { name, hours: 'not shared' };
      return {
        name,
        hours: toHours(playtimeForever),
        hoursInLast2Weeks: playtime2weeks ? toHours(playtime2weeks) : undefined,
      };
    }),
  };
}

export function describeWishlistGame(game: WishlistGame, context: DescriptionContext) {
  const nameOf = describeMember(context.members, context.steamAccountId);
  return {
    ...describeFamilyGame(game, game.reviews ?? undefined, context),
    inLibrary: false,
    isDlc: game.isDlc || undefined,
    comingSoon: game.comingSoon ?? undefined,
    price: game.price ?? (game.isFree ? 'free' : 'cannot be bought'),
    wishedBy: game.wishedBy.map(nameOf),
  };
}

function describeFamilyGame(
  game: FamilyGame,
  reviews: GameReviews | undefined,
  { tags, members, steamAccountId }: DescriptionContext,
) {
  return {
    appid: game.appid,
    name: game.name,
    releasedOn: game.releaseDate ?? undefined,
    steamReviews: reviews && `${reviews.label}, ${reviews.percentPositive}% positive`,
    tags: tags.filter((tag) => game.tagIds.includes(tag.id)).map((tag) => tag.name),
    // The advisor takes the order of "best grade" for grades, unless each game says it has none.
    familyGradeOutOf10: averageGrade(game) ?? 'nobody graded it',
    comments: game.comments.map(({ author, grade, text, createdAt }) => ({
      author:
        author.steamAccountId === steamAccountId
          ? describeMember(members, steamAccountId)(steamAccountId)
          : (author.displayName ?? author.steamId64),
      gradeOutOf10: grade ?? undefined,
      writtenOn: createdAt.slice(0, 10),
      // Cutting can split an emoji, which would not be valid text anymore.
      text: text.slice(0, ADVISOR_LIMITS.commentLength).toWellFormed(),
    })),
  };
}

function averageGrade({ comments }: FamilyGame): number | null {
  const grades = comments.flatMap((comment) => comment.grade ?? []);
  if (grades.length === 0) return null;
  return round(grades.reduce((total, grade) => total + grade, 0) / grades.length);
}

function toHours(minutes: number): number {
  return round(minutes / 60);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
