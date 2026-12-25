import Link from 'next/link';
import ui from '@/components/ui.module.css';
import styles from './library.module.css';

interface EmptyLibraryProps {
  familyId: string;
  hasUnknownMembers: boolean;
}

export function EmptyLibrary({ familyId, hasUnknownMembers }: EmptyLibraryProps) {
  return (
    <div className={styles.empty}>
      <h2>No games to show yet</h2>
      <p>
        {hasUnknownMembers
          ? 'We could not read every library. Members can make their game details public in Steam’s privacy settings. We check again every day.'
          : 'None of the members own a game. Add another Steam account to fill the library.'}
      </p>
      <Link href={`/families/${familyId}/members`} className={`${ui.button} ${ui.primary}`}>
        Go to members
      </Link>
    </div>
  );
}
