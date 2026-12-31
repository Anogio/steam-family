import type { FamilyGame, Member, Tag } from '@steam-family/api-types';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ApiError, callApi } from '@/lib/client-api';
import { findChoice, isTagged, TagChoices } from '@/lib/tag-choices';
import { CommentDialog } from './comment-dialog';
import type { GameCardContext } from './game-card';
import { TagDialog } from './tag-dialog';
import { UnsavedTags } from './unsaved-tags';

const MEMBER_COLORS = 8;
/** A lost connection can otherwise leave a request without an answer for minutes. */
const SAVE_TIMEOUT_MS = 10_000;

interface GameCardsOptions {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  initialTags: Tag[];
  /** Whether a game can be graded, which makes no sense before anyone could play it. */
  canGrade?: (game: FamilyGame) => boolean;
  /** Called after the tags or comments of a game changed, to load them again. */
  onChange: () => void;
}

/** What a view needs to show game cards, and to edit the tags and comments on them. */
export function useGameCards(options: GameCardsOptions) {
  const {
    familyId,
    currentSteamAccountId,
    members,
    initialTags,
    canGrade = () => true,
    onChange,
  } = options;
  const [tags, setTags] = useState(initialTags);
  const [taggedGame, setTaggedGame] = useState<FamilyGame | null>(null);
  const tagsPath = `/families/${familyId}/tags`;
  const [tagChoices] = useState(
    () =>
      new TagChoices({
        save: ({ game, tag, wanted }) =>
          callApi(
            wanted ? 'PUT' : 'DELETE',
            `${tagsPath}/${tag.id}/games/${game.appid}`,
            undefined,
            AbortSignal.timeout(SAVE_TIMEOUT_MS),
          ),
        isTemporary: (cause) => cause instanceof ApiError && cause.isTemporary,
        onShown: ({ id }, assigned) =>
          setTags((current) =>
            current.map((tag) =>
              tag.id === id ? { ...tag, gameCount: tag.gameCount + (assigned ? 1 : -1) } : tag,
            ),
          ),
      }),
  );
  const choices = useSyncExternalStore(tagChoices.subscribe, tagChoices.getAll, tagChoices.getAll);
  const isSaving = [...choices.values()].some((choice) => choice.status === 'saving');
  const [needsReload, setNeedsReload] = useState(false);
  const [commentedGame, setCommentedGame] = useState<FamilyGame | null>(null);
  const colors = useMemo(
    () =>
      new Map(
        members.map((member, index) => [
          member.steamAccountId,
          `var(--member-${index % MEMBER_COLORS})`,
        ]),
      ),
    [members],
  );

  // Games would otherwise leave a filtered list while their tags are still being edited.
  useEffect(() => {
    if (!needsReload || taggedGame || isSaving) return;
    setNeedsReload(false);
    onChange();
    callApi<Tag[]>('GET', tagsPath).then(setTags, (cause) =>
      console.warn('The tag counts may be outdated', cause),
    );
  }, [needsReload, taggedGame, isSaving, onChange, tagsPath]);

  function choose(game: FamilyGame, tag: Tag, wanted: boolean) {
    tagChoices.choose(game, tag, wanted);
    setNeedsReload(true);
  }

  async function createTag(game: FamilyGame, name: string) {
    const tag = await callApi<Tag>('POST', tagsPath, { name });
    setTags((current) => [...current, tag].toSorted((a, b) => a.name.localeCompare(b.name)));
    choose(game, tag, true);
  }

  const cardContext: GameCardContext = {
    tags,
    members,
    colors,
    currentSteamAccountId,
    isTagged: (game, tagId) => isTagged(choices, game, tagId),
    onEditTags: setTaggedGame,
    onEditComment: setCommentedGame,
  };
  const dialogs = (
    <>
      {taggedGame && (
        <TagDialog
          game={taggedGame}
          options={tags.map((tag) => ({
            tag,
            assigned: isTagged(choices, taggedGame, tag.id),
            choice: findChoice(choices, taggedGame, tag.id),
          }))}
          onChoose={(tag, wanted) => choose(taggedGame, tag, wanted)}
          onCreate={(name) => createTag(taggedGame, name)}
          onClose={() => setTaggedGame(null)}
        />
      )}
      {commentedGame && (
        <CommentDialog
          familyId={familyId}
          game={commentedGame}
          canGrade={canGrade(commentedGame)}
          comment={commentedGame.comments.find(
            (comment) => comment.author.steamAccountId === currentSteamAccountId,
          )}
          onChange={onChange}
          onClose={() => setCommentedGame(null)}
        />
      )}
      <UnsavedTags
        choices={
          taggedGame ? [] : [...choices.values()].filter((choice) => choice.status === 'failed')
        }
        onRetry={({ game, tag, wanted }) => choose(game, tag, wanted)}
        onDismiss={() => tagChoices.dismissFailures()}
      />
    </>
  );
  return { tags, cardContext, dialogs };
}
