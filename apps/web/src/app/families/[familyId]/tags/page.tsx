import ui from '@/components/ui.module.css';
import { getTags } from '@/lib/server-api';
import { TagManager } from './tag-manager';

export default async function TagsPage({ params }: PageProps<'/families/[familyId]/tags'>) {
  const { familyId } = await params;
  const tags = await getTags(familyId);
  return (
    <div className={ui.page}>
      <section className={ui.section}>
        <h1>Tags</h1>
        <p>Everyone in the family shares these tags. Assign them to games from the library.</p>
        <TagManager familyId={familyId} tags={tags} />
      </section>
    </div>
  );
}
