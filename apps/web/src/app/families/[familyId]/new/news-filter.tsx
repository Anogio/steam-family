import Link from 'next/link';
import { NEWS_KIND_LABELS, type NewsKind } from '@/lib/news';
import styles from '../library.module.css';

interface NewsFilterProps {
  familyId: string;
  current: NewsKind | undefined;
}

export function NewsFilter({ familyId, current }: NewsFilterProps) {
  const path = `/families/${familyId}/new`;
  const choices = [
    { label: 'All', href: path, isCurrent: !current },
    ...Object.entries(NEWS_KIND_LABELS).map(([kind, label]) => ({
      label,
      href: `${path}?kind=${kind}`,
      isCurrent: kind === current,
    })),
  ];
  return (
    <nav className={styles.chips} aria-label="Type of news">
      {choices.map(({ label, href, isCurrent }) => (
        <Link
          key={label}
          href={href}
          className={styles.chip}
          aria-current={isCurrent ? 'page' : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
