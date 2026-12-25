'use client';

import type { CurrentUser, Family, SteamProfile } from '@steam-family/api-types';
import { useRouter } from 'next/navigation';
import { type FormEvent, useId, useRef, useState } from 'react';
import { AccountPicker } from '@/components/account-picker';
import { Avatar } from '@/components/avatar';
import { FieldError } from '@/components/field-error';
import { PrivateLibraryNotice } from '@/components/private-library-notice';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { memberName } from '@/lib/library';
import { isLibraryPublic } from '@/lib/library-availability';
import { useAction } from '@/lib/use-action';
import styles from './create-family.module.css';

interface PickedAccount {
  profile: SteamProfile;
  library: 'checking' | 'public' | 'private';
}

export function CreateFamilyForm({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<PickedAccount[]>([]);
  const { pending, error, run } = useAction();
  const recheck = useAction();
  const id = useId();
  const lacksName = name.trim() === '';

  function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (lacksName) return nameInput.current?.focus();
    void run(async () => {
      const steamId64s = picked.map(({ profile }) => profile.steamId64);
      const family = await callApi<Family>('POST', '/families', { name, steamId64s });
      router.push(`/families/${family.id}`);
    });
  }

  const remove = (steamId64: string) =>
    setPicked((current) => current.filter(({ profile }) => profile.steamId64 !== steamId64));

  const setLibrary = (steamId64: string, library: PickedAccount['library']) =>
    setPicked((current) =>
      current.map((account) =>
        account.profile.steamId64 === steamId64 ? { ...account, library } : account,
      ),
    );

  async function checkLibrary(steamId64: string): Promise<void> {
    setLibrary(steamId64, (await isLibraryPublic(steamId64)) ? 'public' : 'private');
  }

  async function pick(profile: SteamProfile): Promise<boolean> {
    setPicked((current) => [...current, { profile, library: 'checking' }]);
    try {
      await checkLibrary(profile.steamId64);
    } catch (cause) {
      remove(profile.steamId64);
      throw cause;
    }
    return true;
  }

  const isChecking = picked.some(({ library }) => library === 'checking');
  const privateProfiles = picked
    .filter(({ library }) => library === 'private')
    .map(({ profile }) => profile);

  return (
    <form onSubmit={submit} noValidate className={styles.form}>
      <div className={ui.field}>
        <label htmlFor={id} className={ui.label}>
          Family name
        </label>
        <input
          ref={nameInput}
          id={id}
          className={ui.input}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          autoComplete="off"
          required
          aria-invalid={submitted && lacksName}
          aria-describedby={`${id}-name-error`}
        />
        <FieldError id={`${id}-name-error`}>{submitted && lacksName && 'Enter a name'}</FieldError>
      </div>

      <section className={ui.section} aria-labelledby={`${id}-people`}>
        <h2 id={`${id}-people`}>Who is in it?</h2>
        <AccountPicker
          pickedIds={new Set([user.steamId64, ...picked.map(({ profile }) => profile.steamId64)])}
          pickedLabel="Selected"
          privateIds={new Set(privateProfiles.map((profile) => profile.steamId64))}
          onPick={pick}
        />
        <ul className={styles.people} aria-label="Selected members">
          <li className={styles.person}>
            <Avatar url={user.avatarUrl} name={memberName(user)} size={28} />
            <span className={styles.name}>{memberName(user)} (you)</span>
          </li>
          {picked.map(({ profile, library }) => (
            <li
              key={profile.steamId64}
              className={`${styles.person} ${library === 'private' ? styles.private : ''}`}
            >
              <Avatar url={profile.avatarUrl} name={profile.displayName} size={28} />
              <span className={styles.name}>{profile.displayName}</span>
              {library === 'checking' && <span className={ui.hint}>Checking…</span>}
              {library === 'private' && <span className={styles.status}>Not public</span>}
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remove ${profile.displayName}`}
                onClick={() => remove(profile.steamId64)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {privateProfiles.map((profile) => (
          <PrivateLibraryNotice
            key={profile.steamId64}
            name={profile.displayName}
            isChecking={recheck.pending}
            onCheckAgain={() => recheck.run(() => checkLibrary(profile.steamId64))}
          />
        ))}
        {recheck.error && (
          <p role="alert" className={ui.error}>
            {recheck.error}
          </p>
        )}
      </section>

      <div className={ui.field}>
        <button
          type="submit"
          className={`${ui.button} ${ui.primary}`}
          disabled={pending || isChecking || privateProfiles.length > 0}
          aria-describedby={`${id}-blocked`}
        >
          {pending ? 'Creating family…' : describeSubmit(picked.length + 1)}
        </button>
        <p id={`${id}-blocked`} className={ui.hint}>
          {privateProfiles.length > 0 &&
            'Everyone you add needs a public library. Remove the people marked “Not public” to continue.'}
        </p>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
      </div>
    </form>
  );
}

function describeSubmit(memberCount: number): string {
  return memberCount === 1 ? 'Create family' : `Create family with ${memberCount} members`;
}
