import { DEFAULT_GAME_QUERY } from '@/lib/library';
import { getCurrentUser, getGames, getMembers, getTags } from '@/lib/server-api';
import { LibraryView } from './library-view';

export default async function LibraryPage({ params }: PageProps<'/families/[familyId]'>) {
  const { familyId } = await params;
  const [user, members, firstPage, tags] = await Promise.all([
    getCurrentUser(),
    getMembers(familyId),
    getGames(familyId, DEFAULT_GAME_QUERY),
    getTags(familyId),
  ]);
  return (
    <LibraryView
      key={familyId}
      familyId={familyId}
      currentSteamAccountId={user.steamAccountId}
      members={members}
      firstPage={firstPage}
      initialTags={tags}
    />
  );
}
