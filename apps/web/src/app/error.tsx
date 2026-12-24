'use client';

import ui from '@/components/ui.module.css';
import styles from './page.module.css';

export default function ErrorPage() {
  return (
    <main className={styles.main}>
      <h1>This page could not load</h1>
      <p className={styles.lead}>The server did not answer as expected. Try again in a moment.</p>
      <button type="button" className={ui.button} onClick={() => window.location.reload()}>
        Reload
      </button>
    </main>
  );
}
