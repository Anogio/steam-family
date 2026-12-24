import type { Metadata } from 'next';
import Link from 'next/link';
import ui from '@/components/ui.module.css';
import { getCurrentUser, getFamilies } from '@/lib/server-api';
import styles from '../../page.module.css';
import { CreateFamilyForm } from './create-family-form';

export const metadata: Metadata = { title: 'New family' };

export default async function NewFamilyPage() {
  const [user, families] = await Promise.all([getCurrentUser(), getFamilies()]);
  const [firstFamily] = families;
  return (
    <main className={styles.main}>
      <h1>Create a family</h1>
      <p className={styles.lead}>
        You join it as {user.displayName ?? 'its first member'}. After that you can add other Steam
        accounts, even if their owners have never signed in here.
      </p>
      <div className={styles.wide}>
        <CreateFamilyForm />
      </div>
      {firstFamily && (
        <Link href={`/families/${firstFamily.id}`} className={ui.hint}>
          Back to {firstFamily.name}
        </Link>
      )}
    </main>
  );
}
