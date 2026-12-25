import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { NotePage } from '@steam-family/api-types';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { GamesRepository } from '../games/games.repository.ts';
import { AppError } from '../shared/errors.ts';
import { appidPipe, offsetSchema, storableText, ZodPipe } from '../shared/validation.ts';
import { NotesRepository } from './notes.repository.ts';

const noteSchema = z.object(
  {
    text: storableText('Write something first').pipe(
      z
        .string()
        .trim()
        .min(1, 'Write something first')
        .max(500, 'Notes must be 500 characters or fewer'),
    ),
    thumbsUp: z.boolean({ error: 'Choose thumbs up or thumbs down' }),
  },
  { error: 'Write something first' },
);

@Controller('families/:familyId')
@UseGuards(FamilyAccessGuard)
export class NotesController {
  constructor(
    private readonly notes: NotesRepository,
    private readonly games: GamesRepository,
  ) {}

  @Get('notes')
  list(
    @Param('familyId') familyId: string,
    @Query('offset', new ZodPipe(offsetSchema)) offset: number,
  ): Promise<NotePage> {
    return this.notes.list(familyId, offset);
  }

  /** Each member has at most one note per game, so saving again replaces it. */
  @Put('games/:appid/note')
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
      { text: body.text, thumbsUp: body.thumbsUp },
    );
  }

  @Delete('games/:appid/note')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('familyId') familyId: string,
    @Param('appid', appidPipe) appid: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.notes.delete({ familyId, appid, authorSteamAccountId: user.steamAccountId });
  }
}
