import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import type { HttpConfig } from '../shared/config.ts';

export const ADVISOR_MODEL = Symbol('ADVISOR_MODEL');

/** `null` when the site has no key. */
export type AdvisorModel = LanguageModel | null;

export function createAdvisorModel({ openAiApiKey }: HttpConfig): AdvisorModel {
  return openAiApiKey ? createOpenAI({ apiKey: openAiApiKey })('gpt-6-luna') : null;
}
