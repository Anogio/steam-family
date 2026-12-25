'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useId, useState } from 'react';
import { AccountPicker } from '@/components/account-picker';
import { Avatar } from '@/components/avatar';
import ui from '@/components/ui.module.css';
import type { CurrentUser, Family, SteamProfile } from '@/lib/api-types';
import { callApi } from '@/lib/client-api';
import { memberName } from '@/lib/library';
import { useAction } from '@/lib/use-action';
import styles from './create-family.module.css';

export function CreateFamilyForm({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<SteamProfile[]>([]);
  const { pending, error, run } = useAction();
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const steamId64s = picked.map((profile) => profile.steamId64);
      const family = await callApi<Family>('POST', '/families', { name, steamId64s });
      router.push(`/families/${family.id}`);
    });
  }

  const remove = (steamId64: string) =>
    setPicked((current) => current.filter((profile) => profile.steamId64 !== steamId64));

  return (
    <form onSubmit={submit} className={styles.form}>
      <div className={ui.field}>
        <label htmlFor={id} className={ui.label}>
          Family name
        </label>
        <input
          id={id}
          className={ui.input}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          autoComplete="off"
          required
        />
      </div>

      <section className={ui.section} aria-labelledby={`${id}-people`}>
        <h2 id={`${id}-people`}>Who is in it?</h2>
        <AccountPicker
          pickedIds={new Set([user.steamId64, ...picked.map((profile) => profile.steamId64)])}
          pickedLabel="Selected"
          onPick={(profile) => setPicked((current) => [...current, profile])}
        />
        <ul className={styles.people} aria-label="Selected members">
          <li className={styles.person}>
            <Avatar url={user.avatarUrl} name={memberName(user)} size={28} />
            <span className={styles.name}>{memberName(user)} (you)</span>
          </li>
          {picked.map((profile) => (
            <li key={profile.steamId64} className={styles.person}>
              <Avatar url={profile.avatarUrl} name={profile.displayName} size={28} />
              <span className={styles.name}>{profile.displayName}</span>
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
      </section>

      <div className={ui.field}>
        <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={pending}>
          {pending ? 'Creating family…' : describeSubmit(picked.length + 1)}
        </button>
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
