import Link from 'next/link';
import ui from '@/components/ui.module.css';
import styles from './page.module.css';

export default function NotFound() {
  return (
    <main className={styles.main}>
      <h1>Page not found</h1>
      <p className={styles.lead}>
        It may have been deleted, or you may no longer be a member of this family.
      </p>
      <Link href="/" className={ui.button}>
        Go to your library
      </Link>
    </main>
  );
}
