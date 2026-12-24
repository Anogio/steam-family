'use client';

import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { ConfirmButton } from '@/components/confirm-button';
import ui from '@/components/ui.module.css';
import type { Member } from '@/lib/api-types';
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

  const collect = () =>
    run(async () => {
      await callApi('POST', `${path}/collection`);
      router.refresh();
    });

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
        <p className={ui.hint}>{describeLibrary(member)}</p>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
      </div>
      <button type="button" className={ui.button} disabled={pending} onClick={collect}>
        {pending ? 'Working…' : 'Collect now'}
      </button>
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
