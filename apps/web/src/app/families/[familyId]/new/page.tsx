import type { Metadata } from 'next';
import ui from '@/components/ui.module.css';
import { newsPath, parseNewsKind } from '@/lib/news';
import { getCurrentUser, getMembers, getNews, getTags } from '@/lib/server-api';
import { LibraryBar } from '../library-bar';
import { NewsFeed } from './news-feed';
import { NewsFilter } from './news-filter';

export const metadata: Metadata = { title: 'New' };

export default async function NewPage({
  params,
  searchParams,
}: PageProps<'/families/[familyId]/new'>) {
  const { familyId } = await params;
  const kind = parseNewsKind((await searchParams).kind);
  const [user, members, tags, firstPage] = await Promise.all([
    getCurrentUser(),
    getMembers(familyId),
    getTags(familyId),
    getNews(newsPath(familyId, kind)),
  ]);
  return (
    <>
      <LibraryBar familyId={familyId} current="new" />
      <section className={ui.section}>
        <h1 className={ui.visuallyHidden}>New in the family</h1>
        {(kind || firstPage.itemCount > 0) && <NewsFilter familyId={familyId} current={kind} />}
        <NewsFeed
          key={`${familyId}/${kind}`}
          kind={kind}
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
