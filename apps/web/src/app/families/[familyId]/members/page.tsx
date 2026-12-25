import Link from 'next/link';
import { RefreshWhileCollecting } from '@/components/refresh-while-collecting';
import ui from '@/components/ui.module.css';
import { getCurrentUser, getFamily, getMembers } from '@/lib/server-api';
import { AddMemberForm } from './add-member-form';
import { FamilySettings } from './family-settings';
import { MemberList } from './member-list';

export default async function MembersPage({ params }: PageProps<'/families/[familyId]/members'>) {
  const { familyId } = await params;
  const [user, family, members] = await Promise.all([
    getCurrentUser(),
    getFamily(familyId),
    getMembers(familyId),
  ]);
  return (
    <div className={ui.page}>
      <RefreshWhileCollecting members={members} />
      <section className={ui.section}>
        <h1>Members</h1>
        <MemberList
          familyId={familyId}
          members={members}
          currentSteamAccountId={user.steamAccountId}
        />
      </section>
      <section className={ui.section}>
        <h2>Add a Steam account</h2>
        <AddMemberForm familyId={familyId} members={members} />
      </section>
      <section className={ui.section}>
        <h2>Family settings</h2>
        <FamilySettings key={family.name} family={family} />
        <p className={ui.hint}>
          Need a separate group? <Link href="/families/new">Create another family</Link>
        </p>
      </section>
    </div>
  );
}
