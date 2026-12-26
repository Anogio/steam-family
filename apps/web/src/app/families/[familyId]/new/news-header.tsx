import type { AccountSummary } from '@steam-family/api-types';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/avatar';
import ui from '@/components/ui.module.css';
import { formatDate } from '@/lib/format';
import { memberName } from '@/lib/library';
import styles from './news-feed.module.css';

interface NewsHeaderProps {
  member: AccountSummary;
  date: string;
  /** What the member did. */
  children: ReactNode;
}

export function NewsHeader({ member, date, children }: NewsHeaderProps) {
  return (
    <div className={styles.header}>
      <Avatar url={member.avatarUrl} name={memberName(member)} size={24} />
      <h2 className={styles.title}>{children}</h2>
      <time dateTime={date} className={ui.hint}>
        {formatDate(date)}
      </time>
    </div>
  );
}
