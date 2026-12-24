import { getLibrary, getTags } from '@/lib/server-api';
import { LibraryView } from './library-view';

export default async function LibraryPage({ params }: PageProps<'/families/[familyId]'>) {
  const { familyId } = await params;
  const [library, tags] = await Promise.all([getLibrary(familyId), getTags(familyId)]);
  return (
    <LibraryView
      key={familyId}
      familyId={familyId}
      members={library.members}
      initialGames={library.games}
      initialTags={tags}
    />
  );
}
