import Link from 'next/link';
import styles from './library-switch.module.css';

interface LibrarySwitchProps {
  familyId: string;
  current: 'games' | 'new';
}

/** The two views of the library. */
export function LibrarySwitch({ familyId, current }: LibrarySwitchProps) {
  const base = `/families/${familyId}`;
  return (
    <nav className={styles.switch} aria-label="Library">
      <Link href={base} aria-current={current === 'games' ? 'page' : undefined}>
        Games
      </Link>
      <Link href={`${base}/new`} aria-current={current === 'new' ? 'page' : undefined}>
        New
      </Link>
    </nav>
  );
}
