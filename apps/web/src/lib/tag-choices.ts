import type { FamilyGame, Tag } from '@steam-family/api-types';

/** Whether a game has a tag, as decided by the user on this page. */
export interface TagChoice {
  game: FamilyGame;
  tag: Tag;
  /** What the user asked for. */
  wanted: boolean;
  /** What to show, which differs from `wanted` when that could not be saved. */
  assigned: boolean;
  status: 'saving' | 'saved' | 'failed';
}

interface TagChoicesOptions {
  save: (choice: TagChoice) => Promise<void>;
  /** Whether another attempt could succeed. */
  isTemporary: (cause: unknown) => boolean;
  /** Called whenever a tag appears on a game or disappears from it. */
  onShown: (tag: Tag, assigned: boolean) => void;
}

const RETRY_DELAYS_MS = [1_000, 3_000];

/**
 * Shows choices at once and saves them in the background. The choices for one tag of one game are
 * saved one after the other, so that the last one wins on the server too.
 */
export class TagChoices {
  /** They hold until the page is left, because lists that are still loading would undo them. */
  private choices: ReadonlyMap<string, TagChoice> = new Map();
  /** The last choice that the server confirmed, or `undefined` if that is uncertain. */
  private readonly confirmed = new Map<string, boolean | undefined>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly options: TagChoicesOptions) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getAll = () => this.choices;

  choose(game: FamilyGame, tag: Tag, wanted: boolean): void {
    const key = choiceKey(game, tag.id);
    const isSaving = this.choices.get(key)?.status === 'saving';
    const previous = isTagged(this.choices, game, tag.id);
    if (!this.confirmed.has(key)) this.confirmed.set(key, previous);
    this.set(key, { game, tag, wanted, assigned: wanted, status: 'saving' });
    if (!isSaving) void this.saveLatest(key, previous);
  }

  /** Forgets the choices that could not be saved. */
  dismissFailures(): void {
    this.update([...this.choices].filter(([, choice]) => choice.status !== 'failed'));
  }

  private async saveLatest(key: string, previous: boolean): Promise<void> {
    let fallback = previous;
    for (;;) {
      const choice = this.choices.get(key);
      if (!choice) return;
      if (choice.wanted === this.confirmed.get(key)) {
        return this.set(key, { ...choice, status: 'saved' });
      }
      const isSaved = await this.attempt(key, choice);
      this.confirmed.set(key, isSaved ? choice.wanted : undefined);
      if (isSaved) fallback = choice.wanted;
      else if (this.choices.get(key)?.wanted === choice.wanted) {
        return this.set(key, { ...choice, assigned: fallback, status: 'failed' });
      }
    }
  }

  /** Gives up early when the user has changed their mind. */
  private async attempt(key: string, choice: TagChoice): Promise<boolean> {
    for (const delay of [...RETRY_DELAYS_MS, null]) {
      try {
        await this.options.save(choice);
        return true;
      } catch (cause) {
        if (delay === null || !this.options.isTemporary(cause)) return false;
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (this.choices.get(key)?.wanted !== choice.wanted) return false;
      }
    }
    return false;
  }

  private set(key: string, choice: TagChoice): void {
    const { game, tag, assigned } = choice;
    if (isTagged(this.choices, game, tag.id) !== assigned) this.options.onShown(tag, assigned);
    this.update([...this.choices, [key, choice]]);
  }

  private update(entries: [string, TagChoice][]): void {
    this.choices = new Map(entries);
    for (const listener of this.listeners) listener();
  }
}

export function findChoice(
  choices: ReadonlyMap<string, TagChoice>,
  game: FamilyGame,
  tagId: string,
): TagChoice | undefined {
  return choices.get(choiceKey(game, tagId));
}

export function isTagged(
  choices: ReadonlyMap<string, TagChoice>,
  game: FamilyGame,
  tagId: string,
): boolean {
  return findChoice(choices, game, tagId)?.assigned ?? game.tagIds.includes(tagId);
}

function choiceKey(game: FamilyGame, tagId: string): string {
  return `${game.appid}/${tagId}`;
}
