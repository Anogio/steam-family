import type { Metadata } from 'next';
import ui from '@/components/ui.module.css';
import { getNews } from '@/lib/server-api';
import { LibrarySwitch } from '../library-switch';
import { NewsFeed } from './news-feed';

export const metadata: Metadata = { title: 'New' };

export default async function NewPage({ params }: PageProps<'/families/[familyId]/new'>) {
  const { familyId } = await params;
  const firstPage = await getNews(familyId);
  return (
    <>
      <LibrarySwitch familyId={familyId} current="new" />
      <div className={ui.page}>
        <section className={ui.section}>
          <h1 className={ui.visuallyHidden}>New in the family</h1>
          <NewsFeed key={familyId} familyId={familyId} firstPage={firstPage} />
        </section>
      </div>
    </>
  );
}
