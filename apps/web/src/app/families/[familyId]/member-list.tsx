import type { CSSProperties, ReactNode } from 'react';
import styles from './game-card.module.css';

interface MemberListProps {
  label: string;
  members: {
    steamAccountId: string;
    name: string;
    color: string | undefined;
    detail?: ReactNode;
  }[];
}

/** Members in their color, each with what the card says about them. */
export function MemberList({ label, members }: MemberListProps) {
  return (
    <ul className={styles.members} aria-label={label}>
      {members.map(({ steamAccountId, name, color, detail }) => (
        <li key={steamAccountId} style={memberColor(color)}>
          {name}
          {detail !== undefined && <span className={styles.soft}> {detail}</span>}
        </li>
      ))}
    </ul>
  );
}

export function memberColor(color: string | undefined): CSSProperties {
  return { '--member': color } as CSSProperties;
}
