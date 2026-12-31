import { Chat, useChat } from '@ai-sdk/react';
import type { AdvisorMessage } from '@steam-family/api-types';
import { DefaultChatTransport, type UIMessage } from 'ai/ui';
import { useState } from 'react';
import { errorMessage, requestApi } from '@/lib/client-api';
import { useAdvisorChatRef } from './advisor-chat';

export function useAdvisor(familyId: string) {
  const chatRef = useAdvisorChatRef();
  const [chat] = useState(() => {
    chatRef.current ??= createChat(familyId);
    return chatRef.current;
  });
  const { messages, status } = useChat({ chat });
  const [error, setError] = useState<string | null>(null);

  /** Returns `false` if the question was not answered. It then leaves the conversation. */
  async function ask(question: string): Promise<boolean> {
    setError(null);
    const previous = chat.messages;
    await chat.sendMessage({ text: question });
    if (!chat.error) return true;
    setError(errorMessage(chat.error));
    chat.clearError();
    chat.messages = previous;
    return false;
  }

  function startOver() {
    setError(null);
    chat.messages = [];
  }

  return {
    messages,
    isAnswering: status === 'submitted' || status === 'streaming',
    error,
    ask,
    startOver,
  };
}

function createChat(familyId: string): Chat<UIMessage> {
  return new Chat({
    transport: new DefaultChatTransport({
      prepareSendMessagesRequest: ({ messages }) => ({
        body: { messages: messages.map(toAdvisorMessage) },
      }),
      fetch: (_, init) =>
        requestApi(
          'POST',
          `/families/${familyId}/advisor`,
          JSON.parse(String(init?.body)),
          init?.signal,
        ),
    }),
  });
}

function toAdvisorMessage(message: UIMessage): AdvisorMessage {
  return { role: message.role === 'user' ? 'user' : 'assistant', text: textOf(message) };
}

export function textOf(message: UIMessage | undefined): string {
  return (message?.parts ?? [])
    .flatMap((part) => (part.type === 'text' && part.text.trim() ? [part.text.trim()] : []))
    .join('\n\n');
}
