import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { GamesRepository } from '../games/games.repository.ts';
import { AppError } from '../shared/errors.ts';
import { appidPipe, storableText, ZodPipe } from '../shared/validation.ts';
import { CommentsRepository } from './comments.repository.ts';

const GRADE_ERROR = 'Choose a grade from 1 to 10';

const commentSchema = z.object(
  {
    text: storableText('Write a comment').pipe(
      z
        .string()
        .trim()
        .min(1, 'Write a comment')
        .max(10_000, 'Comments must be 10,000 characters or fewer'),
    ),
    grade: z.int(GRADE_ERROR).min(1, GRADE_ERROR).max(10, GRADE_ERROR).nullable().default(null),
  },
  { error: 'Write a comment' },
);

@Controller('families/:familyId/games/:appid/comment')
@UseGuards(FamilyAccessGuard)
export class CommentsController {
  constructor(
    private readonly comments: CommentsRepository,
    private readonly games: GamesRepository,
  ) {}

  /** Each member has at most one comment per game, so saving again replaces it. */
  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  async save(
    @Param('familyId') familyId: string,
    @Param('appid', appidPipe) appid: number,
    @Body(new ZodPipe(commentSchema)) body: z.infer<typeof commentSchema>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    if (!(await this.games.exists(appid))) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found');
    }
    await this.comments.save(
      { familyId, appid, authorSteamAccountId: user.steamAccountId },
      { text: body.text, grade: body.grade },
    );
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('familyId') familyId: string,
    @Param('appid', appidPipe) appid: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.comments.delete({ familyId, appid, authorSteamAccountId: user.steamAccountId });
  }
}
