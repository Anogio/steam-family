import type { Metadata } from 'next';
import ui from '@/components/ui.module.css';
import { getNotes } from '@/lib/server-api';
import { NoteFeed } from './note-feed';

export const metadata: Metadata = { title: 'New' };

export default async function NewPage({ params }: PageProps<'/families/[familyId]/new'>) {
  const { familyId } = await params;
  const firstPage = await getNotes(familyId);
  return (
    <div className={ui.page}>
      <section className={ui.section}>
        <h1>New notes</h1>
        <NoteFeed key={familyId} familyId={familyId} firstPage={firstPage} />
      </section>
    </div>
  );
}
