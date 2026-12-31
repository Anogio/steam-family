import type { OpenAILanguageModelResponsesOptions } from '@ai-sdk/openai';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { AdvisedGames, AdvisorMessage, AdvisorStatus } from '@steam-family/api-types';
import { isStepCount, streamText, toUIMessageStream, type UIMessageChunk } from 'ai';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { AppError, describeError } from '../shared/errors.ts';
import { TagsRepository } from '../tags/tags.repository.ts';
import { GetFamilyWishlist } from '../wishlist/get-family-wishlist.ts';
import { advisorInstructions } from './advisor-instructions.ts';
import { ADVISOR_LIMITS } from './advisor-limits.ts';
import { ADVISOR_MODEL, type AdvisorModel } from './advisor-model.ts';
import { AdvisorTools } from './advisor-tools.ts';
import { AdvisorUsageRepository } from './advisor-usage.repository.ts';

/** Helps a user pick their next game. */
@Injectable()
export class Advisor {
  private readonly logger = new Logger('Advisor');

  constructor(
    @Inject(ADVISOR_MODEL) private readonly model: AdvisorModel,
    private readonly usage: AdvisorUsageRepository,
    private readonly tools: AdvisorTools,
    private readonly library: GetFamilyLibrary,
    private readonly wishlist: GetFamilyWishlist,
    private readonly tags: TagsRepository,
  ) {}

  getStatus(): AdvisorStatus {
    return { isAvailable: this.model !== null };
  }

  async listGames(familyId: string, appids: number[]): Promise<AdvisedGames> {
    const library = await this.library.listGames(familyId, appids);
    const isMissing = appids.some((appid) => !library.some((game) => game.appid === appid));
    // Wishlists can need several requests to Steam.
    const { games } = isMissing ? await this.wishlist.execute(familyId) : { games: [] };
    return { library, wishlist: games.filter((game) => appids.includes(game.appid)) };
  }

  /**
   * Streams the answer to the last message. Nothing of the conversation is stored: the page sends all
   * of it with every question.
   */
  async ask(
    familyId: string,
    { userId, steamAccountId }: AuthenticatedUser,
    conversation: AdvisorMessage[],
    signal: AbortSignal,
  ): Promise<ReadableStream<UIMessageChunk>> {
    const { model } = this;
    if (!model) {
      throw new AppError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'ADVISOR_UNAVAILABLE',
        'The advisor is not available on this site.',
      );
    }
    checkLength(conversation);
    const [members, tags] = await Promise.all([
      this.library.listMembers(familyId),
      this.tags.list(familyId),
    ]);
    await this.countQuestion(userId);

    const context = { members, tags, steamAccountId };
    const result = streamText({
      model,
      instructions: advisorInstructions({ ...context, today: new Date() }),
      messages: conversation.map(({ role, text }) => ({ role, content: text })),
      tools: this.tools.create(familyId, context),
      stopWhen: isStepCount(ADVISOR_LIMITS.steps),
      prepareStep: ({ stepNumber }) =>
        stepNumber === ADVISOR_LIMITS.steps - 1 ? { toolChoice: 'none' } : {},
      maxOutputTokens: ADVISOR_LIMITS.outputTokensPerStep,
      timeout: ADVISOR_LIMITS.answerMs,
      abortSignal: signal,
      providerOptions: {
        openai: {
          // Otherwise OpenAI keeps the conversations for 30 days to show them in its dashboard.
          store: false,
          reasoningEffort: 'low',
          reasoningSummary: null,
          textVerbosity: 'low',
          // Lets OpenAI block one abusive user rather than the whole site.
          safetyIdentifier: userId,
        } satisfies OpenAILanguageModelResponsesOptions,
      },
      onError: ({ error }) =>
        this.logger.error({ event: 'advisor_failed', reason: describeError(error) }),
      onEnd: ({ steps, totalUsage }) => {
        this.logger.log({
          event: 'advisor_answered',
          steps: steps.length,
          inputTokens: totalUsage.inputTokens,
          outputTokens: totalUsage.outputTokens,
        });
      },
    });
    const stream = toUIMessageStream({
      stream: result.stream,
      sendReasoning: false,
      onError: () => 'The advisor could not answer. Try again in a moment.',
    });
    return stream.pipeThrough(withoutToolOutputs());
  }

  private async countQuestion(userId: string): Promise<void> {
    if ((await this.usage.countQuestionsToday()) >= ADVISOR_LIMITS.questionsPerDay) {
      throw new AppError(
        HttpStatus.TOO_MANY_REQUESTS,
        'ADVISOR_BUSY',
        'The advisor has answered all it can today. Come back tomorrow.',
      );
    }
    const limit = ADVISOR_LIMITS.questionsPerUserAndDay;
    if (!(await this.usage.countQuestion(userId, limit))) {
      throw new AppError(
        HttpStatus.TOO_MANY_REQUESTS,
        'DAILY_LIMIT_REACHED',
        `You can ask ${limit} questions a day. Come back tomorrow.`,
      );
    }
  }
}

function checkLength(conversation: AdvisorMessage[]): void {
  const questionCount = conversation.filter((message) => message.role === 'user').length;
  const length = conversation.reduce((total, message) => total + message.text.length, 0);
  const { questionsPerConversation, conversationLength } = ADVISOR_LIMITS;
  if (questionCount <= questionsPerConversation && length <= conversationLength) return;
  throw new AppError(
    HttpStatus.CONFLICT,
    'CONVERSATION_FULL',
    'This conversation is too long to go on. Start a new one.',
  );
}

/** The page only says that the advisor is searching, and what it finds can be large. */
function withoutToolOutputs(): TransformStream<UIMessageChunk, UIMessageChunk> {
  return new TransformStream({
    transform(chunk, controller) {
      controller.enqueue(
        chunk.type === 'tool-output-available' ? { ...chunk, output: null } : chunk,
      );
    },
  });
}
