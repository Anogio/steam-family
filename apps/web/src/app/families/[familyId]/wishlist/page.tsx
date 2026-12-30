import type { Metadata } from 'next';
import { getCurrentUser, getMembers, getTags } from '@/lib/server-api';
import { WishlistView } from './wishlist-view';

export const metadata: Metadata = { title: 'Wishlist' };

export default async function WishlistPage({ params }: PageProps<'/families/[familyId]/wishlist'>) {
  const { familyId } = await params;
  const [user, members, tags] = await Promise.all([
    getCurrentUser(),
    getMembers(familyId),
    getTags(familyId),
  ]);
  return (
    <WishlistView
      key={familyId}
      familyId={familyId}
      currentSteamAccountId={user.steamAccountId}
      members={members}
      initialTags={tags}
    />
  );
}
