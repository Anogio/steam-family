'use client';

import type { Family } from '@steam-family/api-types';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { useAction } from '@/lib/use-action';
import styles from './layout.module.css';

export function FamilySwitcher({ families, currentId }: { families: Family[]; currentId: string }) {
  const router = useRouter();
  return (
    <select
      aria-label="Current family"
      className={styles.switcher}
      value={currentId}
      onChange={(event) => router.push(`/families/${event.target.value}`)}
    >
      {families.map((family) => (
        <option key={family.id} value={family.id}>
          {family.name}
        </option>
      ))}
    </select>
  );
}

export function FamilyNav({ familyId }: { familyId: string }) {
  const pathname = usePathname();
  const base = `/families/${familyId}`;
  const links = [
    { href: base, label: 'Library' },
    { href: `${base}/new`, label: 'New' },
    { href: `${base}/members`, label: 'Members' },
    { href: `${base}/tags`, label: 'Tags' },
  ];
  return (
    <nav className={styles.nav} aria-label="Family">
      {links.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function SignOutButton() {
  const { pending, error, run } = useAction();
  return (
    <button
      type="button"
      className={ui.button}
      disabled={pending}
      title={error ?? undefined}
      onClick={() =>
        run(async () => {
          await callApi('POST', '/auth/logout');
          // A full page load drops everything the browser still holds for this user.
          window.location.assign('/');
        })
      }
    >
      {error ? 'Try signing out again' : 'Sign out'}
    </button>
  );
}
