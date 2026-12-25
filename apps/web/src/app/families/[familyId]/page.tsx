import { gamesPath, parseLibraryState, toGameQuery } from '@/lib/library';
import { getCurrentUser, getGames, getMembers, getTags } from '@/lib/server-api';
import { LibrarySwitch } from './library-switch';
import { LibraryView } from './library-view';

export default async function LibraryPage({
  params,
  searchParams,
}: PageProps<'/families/[familyId]'>) {
  const { familyId } = await params;
  const [user, members, tags] = await Promise.all([
    getCurrentUser(),
    getMembers(familyId),
    getTags(familyId),
  ]);
  const state = parseLibraryState(toUrlSearchParams(await searchParams));
  const path = gamesPath(familyId, toGameQuery(state, tags, members, user.steamAccountId));
  return (
    <>
      <LibrarySwitch familyId={familyId} current="games" />
      <LibraryView
        key={familyId}
        familyId={familyId}
        currentSteamAccountId={user.steamAccountId}
        members={members}
        first={{ path, page: await getGames(path) }}
        initialTags={tags}
      />
    </>
  );
}

function toUrlSearchParams(values: Record<string, string | string[] | undefined>) {
  return new URLSearchParams(
    Object.entries(values).flatMap(([name, value]) =>
      [value ?? []].flat().map((single): [string, string] => [name, single]),
    ),
  );
}
