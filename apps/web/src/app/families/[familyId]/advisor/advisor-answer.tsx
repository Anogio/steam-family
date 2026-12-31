import type { UIMessage } from 'ai/ui';
import { parseAdvisorText, type TextPart } from '@/lib/advisor-text';
import styles from './advisor.module.css';
import { textOf } from './use-advisor';

interface AdvisorAnswerProps {
  message: UIMessage | undefined;
  isAnswering: boolean;
}

export function AdvisorAnswer({ message, isAnswering }: AdvisorAnswerProps) {
  const activity = isAnswering ? describeActivity(message) : null;
  return (
    <div className={styles.answer}>
      {parseAdvisorText(textOf(message), !isAnswering).map((block, index) =>
        block.kind === 'paragraph' ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: text is only ever added at the end.
          <p key={index}>
            <Line parts={block.parts} />
          </p>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: text is only ever added at the end.
          <ul key={index} className={styles.list}>
            {block.items.map((parts, item) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: text is only ever added at the end.
              <li key={item}>
                <Line parts={parts} />
              </li>
            ))}
          </ul>
        ),
      )}
      {activity && <p className={styles.activity}>{activity}</p>}
    </div>
  );
}

function Line({ parts }: { parts: TextPart[] }) {
  return parts.map((part, index) =>
    part.kind === 'text' ? (
      part.text
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: text is only ever added at the end.
      <strong key={index}>{part.text}</strong>
    ),
  );
}

/** What happens before the next words arrive, or `null` while they do. */
function describeActivity(message: UIMessage | undefined): string | null {
  const last = message?.parts.findLast((part) => part.type !== 'step-start');
  if (last?.type === 'text') return null;
  if (last?.type === 'tool-getSteamDetails') return 'Reading about games on Steam…';
  if (last?.type === 'tool-listWishlist') return 'Looking at your wishlist…';
  if (last?.type === 'tool-searchGames') {
    const input = 'input' in last ? (last.input as { ownedByMe?: boolean } | undefined) : undefined;
    return input?.ownedByMe ? 'Looking at your games…' : 'Looking through the library…';
  }
  return 'Thinking…';
}
