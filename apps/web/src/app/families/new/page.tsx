import type { Metadata } from 'next';
import Link from 'next/link';
import ui from '@/components/ui.module.css';
import { getCurrentUser, getFamilies } from '@/lib/server-api';
import styles from '../../page.module.css';
import { CreateFamilyForm } from './create-family-form';

export const metadata: Metadata = { title: 'New family' };

export default async function NewFamilyPage({ searchParams }: PageProps<'/families/new'>) {
  const [{ from }, user, families] = await Promise.all([
    searchParams,
    getCurrentUser(),
    getFamilies(),
  ]);
  const previousFamily = families.find(({ id }) => id === from) ?? families[0];
  return (
    <main className={styles.main}>
      <h1>Create a family</h1>
      <p className={styles.lead}>
        Add members of your Steam family to view all of your games together.
      </p>
      <div className={styles.wide}>
        <CreateFamilyForm user={user} />
      </div>
      {previousFamily && (
        <Link href={`/families/${previousFamily.id}`} className={ui.hint}>
          Back to {previousFamily.name}
        </Link>
      )}
    </main>
  );
}
