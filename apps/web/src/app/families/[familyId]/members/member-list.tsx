'use client';

import type { Member } from '@steam-family/api-types';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { ConfirmButton } from '@/components/confirm-button';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { describeLibrary, memberName } from '@/lib/library';
import { useAction } from '@/lib/use-action';
import styles from './members.module.css';

interface MemberListProps {
  familyId: string;
  members: Member[];
  currentSteamAccountId: string;
}

export function MemberList({ familyId, members, currentSteamAccountId }: MemberListProps) {
  return (
    <ul className={styles.list}>
      {members.map((member) => (
        <MemberRow
          key={member.steamAccountId}
          path={`/families/${familyId}/members/${member.steamAccountId}`}
          member={member}
          isCurrentUser={member.steamAccountId === currentSteamAccountId}
          canRemove={members.length > 1}
        />
      ))}
    </ul>
  );
}

interface MemberRowProps {
  path: string;
  member: Member;
  isCurrentUser: boolean;
  canRemove: boolean;
}

function MemberRow({ path, member, isCurrentUser, canRemove }: MemberRowProps) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const name = memberName(member);

  const remove = () =>
    run(async () => {
      await callApi('DELETE', path);
      // Members who remove themselves can no longer open this family.
      if (isCurrentUser) router.replace('/');
      else router.refresh();
    });

  return (
    <li className={styles.member}>
      <Avatar url={member.avatarUrl} name={name} size={44} />
      <div className={styles.text}>
        <p className={styles.name}>
          {member.profileUrl ? (
            <a href={member.profileUrl} target="_blank" rel="noreferrer">
              {name}
            </a>
          ) : (
            name
          )}
          {isCurrentUser && ' (you)'}
        </p>
        <p className={ui.hint} aria-live="polite">
          {describeLibrary(member)}
          {member.libraryState === 'unavailable' &&
            '. Its owner can make “Game details” public in Steam’s privacy settings.'}
        </p>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
      </div>
      {canRemove && (
        <ConfirmButton
          label={isCurrentUser ? 'Leave' : 'Remove'}
          confirmLabel={isCurrentUser ? 'Leave family' : `Remove ${name}`}
          pending={pending}
          onConfirm={remove}
        />
      )}
    </li>
  );
}
