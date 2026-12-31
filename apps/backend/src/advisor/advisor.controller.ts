import { Body, Controller, Get, Logger, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { AdvisedGames, AdvisorStatus } from '@steam-family/api-types';
import { pipeUIMessageStreamToResponse } from 'ai';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { describeError } from '../shared/errors.ts';
import { appidSchema, commaSeparated, storableText, ZodPipe } from '../shared/validation.ts';
import { Advisor } from './advisor.ts';
import { ADVISOR_LIMITS } from './advisor-limits.ts';

const { questionLength } = ADVISOR_LIMITS;

/** The browser keeps the conversation, so it can send anything. */
const conversationSchema = z.object(
  {
    messages: z
      .array(
        z.discriminatedUnion('role', [
          z.object({
            role: z.literal('user'),
            text: storableText('Write a question').pipe(
              z
                .string()
                .trim()
                .min(1, 'Write a question')
                .max(questionLength, `Questions must be ${questionLength} characters or fewer`),
            ),
          }),
          z.object({ role: z.literal('assistant'), text: z.string().min(1, 'Invalid answer') }),
        ]),
        { error: 'Write a question' },
      )
      .refine(
        (messages) =>
          messages.length % 2 === 1 &&
          messages.every(({ role }, index) => role === (index % 2 === 0 ? 'user' : 'assistant')),
        'Questions and answers must alternate, and end with a question',
      ),
  },
  { error: 'Write a question' },
);

const gamesQueryPipe = new ZodPipe(
  commaSeparated().pipe(z.array(appidSchema).max(100, 'Ask for 100 games or fewer')),
);

@Controller('families/:familyId/advisor')
@UseGuards(FamilyAccessGuard)
export class AdvisorController {
  private readonly logger = new Logger('Advisor');

  constructor(private readonly advisor: Advisor) {}

  @Get()
  getStatus(): AdvisorStatus {
    return this.advisor.getStatus();
  }

  @Post()
  async ask(
    @Param('familyId') familyId: string,
    @Body(new ZodPipe(conversationSchema)) { messages }: z.infer<typeof conversationSchema>,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ): Promise<void> {
    // Nobody would read the rest of the answer.
    const leaving = new AbortController();
    response.on('close', () => leaving.abort());
    const stream = await this.advisor.ask(familyId, user, messages, leaving.signal);
    try {
      await pipeUIMessageStreamToResponse({ response, stream });
    } catch (error) {
      // The answer has started, so it is too late for an error response.
      this.logger.warn({ event: 'advisor_stream_failed', reason: describeError(error) });
      response.end();
    }
  }

  @Get('games')
  listGames(
    @Param('familyId') familyId: string,
    @Query('appids', gamesQueryPipe) appids: number[],
  ): Promise<AdvisedGames> {
    return this.advisor.listGames(familyId, appids);
  }
}
