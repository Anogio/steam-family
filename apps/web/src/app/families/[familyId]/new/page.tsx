import type { Metadata } from 'next';
import ui from '@/components/ui.module.css';
import { getCurrentUser, getMembers, getNews, getTags } from '@/lib/server-api';
import { LibraryBar } from '../library-bar';
import { NewsFeed } from './news-feed';

export const metadata: Metadata = { title: 'New' };

export default async function NewPage({ params }: PageProps<'/families/[familyId]/new'>) {
  const { familyId } = await params;
  const [user, members, tags, firstPage] = await Promise.all([
    getCurrentUser(),
    getMembers(familyId),
    getTags(familyId),
    getNews(familyId),
  ]);
  return (
    <>
      <LibraryBar familyId={familyId} current="new" />
      <section className={ui.section}>
        <h1 className={ui.visuallyHidden}>New in the family</h1>
        <NewsFeed
          key={familyId}
          familyId={familyId}
          currentSteamAccountId={user.steamAccountId}
          members={members}
          initialTags={tags}
          firstPage={firstPage}
        />
      </section>
    </>
  );
}
