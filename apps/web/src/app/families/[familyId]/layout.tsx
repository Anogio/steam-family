import type { Metadata } from 'next';
import { Avatar } from '@/components/avatar';
import { memberName } from '@/lib/library';
import { getCurrentUser, getFamilies, getFamily } from '@/lib/server-api';
import { AdvisorChatProvider } from './advisor/advisor-chat';
import { FamilySwitcher } from './family-switcher';
import { FamilyMenu, FamilyNav, SignOutButton } from './header-controls';
import styles from './layout.module.css';

export async function generateMetadata({
  params,
}: LayoutProps<'/families/[familyId]'>): Promise<Metadata> {
  const { name } = await getFamily((await params).familyId);
  return { title: name };
}

export default async function FamilyLayout({
  children,
  params,
}: LayoutProps<'/families/[familyId]'>) {
  const { familyId } = await params;
  const [user, families, family] = await Promise.all([
    getCurrentUser(),
    getFamilies(),
    getFamily(familyId),
  ]);
  const userName = memberName(user);
  return (
    <>
      <header className={styles.header}>
        <FamilySwitcher families={families} current={family} />
        <FamilyMenu>
          <FamilyNav familyId={family.id} />
          <div className={styles.account}>
            <Avatar url={user.avatarUrl} name={userName} size={32} />
            <span className={styles.userName}>{userName}</span>
            <SignOutButton />
          </div>
        </FamilyMenu>
      </header>
      <AdvisorChatProvider key={family.id}>
        <main className={styles.main}>{children}</main>
      </AdvisorChatProvider>
    </>
  );
}
