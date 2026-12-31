export type TextPart =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  /** A game that the advisor suggests. */
  | { kind: 'game'; text: string; appid: number };

export type TextBlock =
  { kind: 'paragraph'; parts: TextPart[] } | { kind: 'list'; items: TextPart[][] };

const GAME_LINK = /\[([^\]\n]+)\]\(game:(\d{1,10})\)/;
const INLINE = new RegExp(`${GAME_LINK.source}|\\*\\*(.+?)\\*\\*`, 'g');
/** A link or bold text whose end has not arrived yet. */
const UNFINISHED = /\[([^\]\n]*)(?:\]?|\]\([^)\n]*)$|\*\*([^*\n]*)\*?$|\*$/;
const LIST_ITEM = /^\s*(?:[-*•]|\d{1,2}[.)])\s+/;

/** Reads the little formatting that the advisor uses. Anything else stays as it is written. */
export function parseAdvisorText(text: string, isComplete = true): TextBlock[] {
  const known = isComplete ? text : text.replace(UNFINISHED, '$1$2');
  const blocks: TextBlock[] = [];
  for (const line of known.split('\n')) {
    if (line.trim() === '') continue;
    const last = blocks.at(-1);
    const parts = parseLine(line.replace(LIST_ITEM, '').trim());
    if (!LIST_ITEM.test(line)) blocks.push({ kind: 'paragraph', parts });
    else if (last?.kind === 'list') last.items.push(parts);
    else blocks.push({ kind: 'list', items: [parts] });
  }
  return blocks;
}

/** The suggested games, in order. */
export function listAdvisedAppids(text: string): number[] {
  const links = text.matchAll(new RegExp(GAME_LINK, 'g'));
  return [...new Set([...links].map((link) => Number(link[2])))];
}

function parseLine(line: string): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of line.matchAll(INLINE)) {
    if (match.index > end) parts.push({ kind: 'text', text: line.slice(end, match.index) });
    end = match.index + match[0].length;
    const [, name, appid, strong] = match;
    if (name && appid) parts.push({ kind: 'game', text: name, appid: Number(appid) });
    else if (strong) parts.push(...emphasize(strong));
  }
  if (end < line.length) parts.push({ kind: 'text', text: line.slice(end) });
  return parts;
}

/** A game can be in bold text. */
function emphasize(text: string): TextPart[] {
  return parseLine(text).map((part) => (part.kind === 'text' ? { ...part, kind: 'strong' } : part));
}
