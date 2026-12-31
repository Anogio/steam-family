'use client';

import type { Chat } from '@ai-sdk/react';
import type { UIMessage } from 'ai/ui';
import { createContext, type ReactNode, type RefObject, useContext, useRef } from 'react';

type ChatRef = RefObject<Chat<UIMessage> | null>;

const AdvisorChatContext = createContext<ChatRef | null>(null);

/** Keeps the conversation while the user looks at other pages of the family. A reload loses it. */
export function AdvisorChatProvider({ children }: { children: ReactNode }) {
  const chat = useRef<Chat<UIMessage>>(null);
  return <AdvisorChatContext value={chat}>{children}</AdvisorChatContext>;
}

export function useAdvisorChatRef(): ChatRef {
  const chat = useContext(AdvisorChatContext);
  if (!chat) throw new Error('The advisor needs an AdvisorChatProvider');
  return chat;
}
