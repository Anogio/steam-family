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
import { NotesRepository } from './notes.repository.ts';

const GRADE_ERROR = 'Choose a grade from 0 to 10';

const noteSchema = z.object(
  {
    text: storableText('Write something first').pipe(
      z
        .string()
        .trim()
        .min(1, 'Write something first')
        .max(500, 'Notes must be 500 characters or fewer'),
    ),
    grade: z.int(GRADE_ERROR).min(0, GRADE_ERROR).max(10, GRADE_ERROR),
  },
  { error: 'Write something first' },
);

@Controller('families/:familyId/games/:appid/note')
@UseGuards(FamilyAccessGuard)
export class NotesController {
  constructor(
    private readonly notes: NotesRepository,
    private readonly games: GamesRepository,
  ) {}

  /** Each member has at most one note per game, so saving again replaces it. */
  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  async save(
    @Param('familyId') familyId: string,
    @Param('appid', appidPipe) appid: number,
    @Body(new ZodPipe(noteSchema)) body: z.infer<typeof noteSchema>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    if (!(await this.games.exists(appid))) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found');
    }
    await this.notes.save(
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
    return this.notes.delete({ familyId, appid, authorSteamAccountId: user.steamAccountId });
  }
}
