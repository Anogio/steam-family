import type { Game, Member, Tag } from '@steam-family/api-types';
import { useMemo, useState } from 'react';
import { callApi } from '@/lib/client-api';
import { CommentDialog } from './comment-dialog';
import type { GameCardContext } from './game-list';
import { TagDialog } from './tag-dialog';

const MEMBER_COLORS = 8;

interface GameCardsOptions {
  familyId: string;
  currentSteamAccountId: string;
  members: Member[];
  initialTags: Tag[];
  /** Called after the tags or comments of a game changed, to load them again. */
  onChange: () => void;
}

/** What a view needs to show game cards, and to edit the tags and comments on them. */
export function useGameCards(options: GameCardsOptions) {
  const { familyId, currentSteamAccountId, members, initialTags, onChange } = options;
  const [tags, setTags] = useState(initialTags);
  const [taggedGame, setTaggedGame] = useState<Game | null>(null);
  const [commentedGame, setCommentedGame] = useState<Game | null>(null);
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
  const tagsPath = `/families/${familyId}/tags`;

  async function setAssigned(appid: number, tagId: string, assigned: boolean) {
    await callApi(assigned ? 'PUT' : 'DELETE', `${tagsPath}/${tagId}/games/${appid}`);
    setTaggedGame((current) => {
      if (current?.appid !== appid) return current;
      const others = current.tagIds.filter((id) => id !== tagId);
      return { ...current, tagIds: assigned ? [...others, tagId] : others };
    });
    onChange();
    setTags(await callApi<Tag[]>('GET', tagsPath));
  }

  async function createTag(appid: number, name: string) {
    const tag = await callApi<Tag>('POST', tagsPath, { name });
    await setAssigned(appid, tag.id, true);
  }

  const cardContext: GameCardContext = {
    tags,
    members,
    colors,
    currentSteamAccountId,
    onEditTags: setTaggedGame,
    onEditComment: setCommentedGame,
  };
  const dialogs = (
    <>
      {taggedGame && (
        <TagDialog
          game={taggedGame}
          tags={tags}
          onToggle={(tagId, assigned) => setAssigned(taggedGame.appid, tagId, assigned)}
          onCreate={(name) => createTag(taggedGame.appid, name)}
          onClose={() => setTaggedGame(null)}
        />
      )}
      {commentedGame && (
        <CommentDialog
          familyId={familyId}
          game={commentedGame}
          comment={commentedGame.comments.find(
            (comment) => comment.author.steamAccountId === currentSteamAccountId,
          )}
          onChange={onChange}
          onClose={() => setCommentedGame(null)}
        />
      )}
    </>
  );
  return { tags, cardContext, dialogs };
}
