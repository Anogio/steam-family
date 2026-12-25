'use client';

import type { Family } from '@steam-family/api-types';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useId, useRef } from 'react';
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

/** In the header, or behind a button on small screens. */
export function FamilyMenu({ children }: { children: ReactNode }) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // biome-ignore lint/correctness/useExhaustiveDependencies: opening another page closes the menu.
  useEffect(() => {
    menu.current?.hidePopover();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className={`${ui.button} ${styles.menuButton}`}
        popoverTarget={id}
        aria-label="Menu"
      >
        <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden="true">
          <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth={2} />
        </svg>
      </button>
      <div ref={menu} id={id} popover="auto" className={styles.menu}>
        {children}
      </div>
    </>
  );
}

export function FamilyNav({ familyId }: { familyId: string }) {
  const pathname = usePathname();
  const base = `/families/${familyId}`;
  const links = [
    { href: base, label: 'Library', isCurrent: [base, `${base}/new`].includes(pathname) },
    { href: `${base}/members`, label: 'Members', isCurrent: pathname === `${base}/members` },
    { href: `${base}/tags`, label: 'Tags', isCurrent: pathname === `${base}/tags` },
  ];
  return (
    <nav className={styles.nav} aria-label="Family">
      {links.map(({ href, label, isCurrent }) => (
        <Link key={href} href={href} aria-current={isCurrent ? 'page' : undefined}>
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
