import { redirect } from 'next/navigation';
import ui from '@/components/ui.module.css';
import { apiUrl } from '@/lib/api-url';
import { findCurrentUser, getFamilies } from '@/lib/server-api';
import styles from './page.module.css';

const LOGIN_ERRORS: Record<string, string> = {
  login_cancelled: 'You cancelled the Steam sign-in.',
  login_failed: 'Steam could not confirm your sign-in. Try again.',
};

export default async function HomePage({ searchParams }: PageProps<'/'>) {
  if (await findCurrentUser()) {
    const [family] = await getFamilies();
    redirect(family ? `/families/${family.id}` : '/families/new');
  }
  const { error } = await searchParams;
  const message = typeof error === 'string' ? LOGIN_ERRORS[error] : undefined;

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Every game your family owns</h1>
      <div className={styles.bar} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <p className={styles.lead}>
        Bring your Steam libraries together, see who has played what, and tag games to decide what
        to play next.
      </p>
      {message && (
        <p role="alert" className={ui.error}>
          {message}
        </p>
      )}
      {/* A plain link: this leaves the app for Steam's own sign-in page. */}
      <a href={apiUrl('/auth/steam')} className={`${ui.button} ${ui.primary}`}>
        Sign in with Steam
      </a>
      <p className={ui.hint}>Steam only tells us who you are. We never see your password.</p>
    </main>
  );
}
