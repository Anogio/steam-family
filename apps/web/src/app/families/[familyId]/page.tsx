import { getCurrentUser, getLibrary, getTags } from '@/lib/server-api';
import { LibraryView } from './library-view';

export default async function LibraryPage({ params }: PageProps<'/families/[familyId]'>) {
  const { familyId } = await params;
  const [user, library, tags] = await Promise.all([
    getCurrentUser(),
    getLibrary(familyId),
    getTags(familyId),
  ]);
  return (
    <LibraryView
      key={familyId}
      familyId={familyId}
      currentSteamAccountId={user.steamAccountId}
      members={library.members}
      initialGames={library.games}
      initialTags={tags}
    />
  );
}
