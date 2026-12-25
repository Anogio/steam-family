import type { Member } from '@steam-family/api-types';
import type { CSSProperties } from 'react';
import { Avatar } from '@/components/avatar';
import ui from '@/components/ui.module.css';
import { describeLibrary, memberName } from '@/lib/library';
import styles from './library.module.css';

interface LibraryMembersProps {
  members: Member[];
  colors: Map<string, string>;
}

export function LibraryMembers({ members, colors }: LibraryMembersProps) {
  return (
    <ul className={styles.members} aria-label="Members">
      {members.map((member) => (
        <li
          key={member.steamAccountId}
          className={styles.member}
          style={{ '--member': colors.get(member.steamAccountId) } as CSSProperties}
        >
          <Avatar url={member.avatarUrl} name={memberName(member)} size={36} />
          <span className={styles.memberText}>
            <span className={styles.memberName}>{memberName(member)}</span>
            <span className={ui.hint}>{describeLibrary(member)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
