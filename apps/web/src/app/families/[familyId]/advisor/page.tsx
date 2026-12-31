import type { Metadata } from 'next';
import { getAdvisorStatus, getCurrentUser, getMembers, getTags } from '@/lib/server-api';
import { AdvisorView } from './advisor-view';

export const metadata: Metadata = { title: 'Advisor' };

export default async function AdvisorPage({ params }: PageProps<'/families/[familyId]/advisor'>) {
  const { familyId } = await params;
  const [user, members, tags, { isAvailable }] = await Promise.all([
    getCurrentUser(),
    getMembers(familyId),
    getTags(familyId),
    getAdvisorStatus(familyId),
  ]);
  return (
    <AdvisorView
      key={familyId}
      familyId={familyId}
      currentSteamAccountId={user.steamAccountId}
      members={members}
      initialTags={tags}
      isAvailable={isAvailable}
    />
  );
}
