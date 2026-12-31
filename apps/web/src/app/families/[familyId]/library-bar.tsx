import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './library-bar.module.css';

interface LibraryBarProps {
  familyId: string;
  current: 'games' | 'new' | 'wishlist' | 'advisor';
  /** Stays in reach next to the switch on large screens. */
  children?: ReactNode;
}

/** Switches between the views of the library, however far the page is scrolled. */
export function LibraryBar({ familyId, current, children }: LibraryBarProps) {
  const base = `/families/${familyId}`;
  return (
    <div className={styles.bar}>
      <nav className={styles.views} aria-label="Library">
        <div className={styles.switch}>
          <Link href={base} aria-current={current === 'games' ? 'page' : undefined}>
            Games
          </Link>
          <Link href={`${base}/new`} aria-current={current === 'new' ? 'page' : undefined}>
            New
          </Link>
          <Link
            href={`${base}/wishlist`}
            aria-current={current === 'wishlist' ? 'page' : undefined}
          >
            Wishlist
          </Link>
          <Link href={`${base}/advisor`} aria-current={current === 'advisor' ? 'page' : undefined}>
            Advisor
          </Link>
        </div>
      </nav>
      {children}
    </div>
  );
}
