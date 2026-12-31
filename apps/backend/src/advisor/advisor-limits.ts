/** Any Steam user can sign in, so these bound what one person, and everyone together, can spend. */
export const ADVISOR_LIMITS = {
  questionLength: 2_000,
  questionsPerConversation: 20,
  /** Of all questions and answers together. */
  conversationLength: 40_000,
  questionsPerUserAndDay: 40,
  questionsPerDay: 400,
  /** Requests to the model for one question. The last one has to be the answer. */
  steps: 8,
  toolCallsPerQuestion: 12,
  outputTokensPerStep: 4_000,
  gamesPerToolCall: 50,
  commentLength: 500,
  gamesPerDetailsCall: 20,
  answerMs: 120_000,
} as const;
