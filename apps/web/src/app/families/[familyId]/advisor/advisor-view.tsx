'use client';

import type { Member, Tag } from '@steam-family/api-types';
import type { UIMessage } from 'ai/ui';
import { useEffect, useRef, useState } from 'react';
import ui from '@/components/ui.module.css';
import { listAdvisedAppids } from '@/lib/advisor-text';
import { useAdvisedGames } from '@/lib/use-advised-games';
import { useGameReviews } from '@/lib/use-game-reviews';
import { GameList } from '../game-list';
import library from '../library.module.css';
import { LibraryBar } from '../library-bar';
import { useGameCards } from '../use-game-cards';
import { WishlistGames } from '../wishlist/wishlist-games';
import styles from './advisor.module.css';
import { AdvisorAnswer } from './advisor-answer';
import { QuestionForm } from './question-form';
import { textOf, useAdvisor } from './use-advisor';

const SUGGESTIONS = [
  'Something I own but never played',
  'A game like the ones I play the most',
  'What does my family recommend for me?',
  'Is anything on my wishlist worth buying now?',
];

interface AdvisorViewProps {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  initialTags: Tag[];
  isAvailable: boolean;
}

/** A conversation that helps the user pick their next game. */
export function AdvisorView({ familyId, isAvailable, ...family }: AdvisorViewProps) {
  const { messages, isAnswering, error, ask, startOver } = useAdvisor(familyId);
  const [question, setQuestion] = useState('');
  /** Increases when tags or comments change, so that the cards follow. */
  const [revision, setRevision] = useState(0);
  const turns = toTurns(messages);
  const answered = isAnswering ? turns.slice(0, -1) : turns;
  const games = useAdvisedGames(
    familyId,
    [...new Set(answered.flatMap((turn) => turn.appids))],
    revision,
  );
  const reviews = useGameReviews(games.library);
  const { cardContext, dialogs } = useGameCards({
    familyId,
    ...family,
    canGrade: ({ appid }) => games.library.some((game) => game.appid === appid),
    onChange: () => setRevision((current) => current + 1),
  });

  const lastTurn = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new question moves to the top.
  useEffect(() => {
    lastTurn.current?.scrollIntoView();
  }, [turns.length]);

  async function submit(text: string) {
    setQuestion('');
    if (!(await ask(text))) setQuestion((current) => current || text);
  }

  return (
    <>
      <LibraryBar familyId={familyId} current="advisor" />
      <div className={styles.advisor}>
        {turns.length === 0 ? (
          <section className={styles.welcome}>
            <h1>What will you play next?</h1>
            {isAvailable ? (
              <>
                <p>
                  Tell the advisor what you are looking for. It knows what you and your family own,
                  play, comment on and wish for.
                </p>
                <div className={styles.suggestions}>
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className={library.chip}
                      disabled={isAnswering}
                      onClick={() => submit(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
                <p className={ui.hint}>
                  Your questions are sent to OpenAI, together with what this site shows about your
                  family: names, playtimes, grades, comments, tags and wishlists. This site does not
                  keep the conversation, so it is gone once you reload or close the page.
                </p>
              </>
            ) : (
              <p>The advisor is not available on this site.</p>
            )}
          </section>
        ) : (
          <>
            <h1 className={ui.visuallyHidden}>Advisor</h1>
            {turns.map((turn, index) => {
              const isLast = index === turns.length - 1;
              const isCurrent = isLast && isAnswering;
              const suggested = <T extends { appid: number }>(all: T[]) =>
                turn.appids.flatMap((appid) => all.find((game) => game.appid === appid) ?? []);
              const libraryGames = isCurrent ? [] : suggested(games.library);
              const wishlistGames = isCurrent ? [] : suggested(games.wishlist);
              return (
                <section
                  key={turn.key}
                  ref={isLast ? lastTurn : undefined}
                  className={styles.turn}
                  aria-busy={isCurrent}
                >
                  <p className={styles.asked}>
                    <span className={ui.visuallyHidden}>You asked: </span>
                    {turn.question}
                  </p>
                  <div role={isLast ? 'status' : undefined}>
                    <AdvisorAnswer message={turn.answer} isAnswering={isCurrent} />
                  </div>
                  {libraryGames.length > 0 && (
                    <GameList games={libraryGames} reviews={reviews} {...cardContext} />
                  )}
                  {wishlistGames.length > 0 && (
                    <WishlistGames games={wishlistGames} {...cardContext} />
                  )}
                </section>
              );
            })}
          </>
        )}

        {isAvailable && (
          <div className={styles.composer}>
            <p role="alert" className={ui.error}>
              {error}
            </p>
            <QuestionForm
              value={question}
              isAnswering={isAnswering}
              onChange={setQuestion}
              onAsk={() => submit(question.trim())}
            />
            {turns.length > 0 && (
              <button
                type="button"
                className={`${library.clear} ${styles.startOver}`}
                disabled={isAnswering}
                onClick={startOver}
              >
                New conversation
              </button>
            )}
          </div>
        )}
      </div>
      {dialogs}
    </>
  );
}

interface Turn {
  key: string;
  question: string;
  answer: UIMessage | undefined;
  appids: number[];
}

/** Each question with its answer, once there is one. */
function toTurns(messages: UIMessage[]): Turn[] {
  return messages.flatMap((message, index) => {
    if (message.role !== 'user') return [];
    const next = messages[index + 1];
    const answer = next?.role === 'assistant' ? next : undefined;
    return [
      {
        key: message.id,
        question: textOf(message),
        answer,
        appids: listAdvisedAppids(textOf(answer)),
      },
    ];
  });
}
