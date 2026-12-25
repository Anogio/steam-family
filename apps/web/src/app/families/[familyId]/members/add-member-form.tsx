'use client';

import { useRouter } from 'next/navigation';
import { type ChangeEvent, type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Avatar } from '@/components/avatar';
import ui from '@/components/ui.module.css';
import type { AddMemberResult, FriendList, Member, SteamProfile } from '@/lib/api-types';
import { ApiError, callApi } from '@/lib/client-api';
import { memberName } from '@/lib/library';
import { filterProfiles, isExactReference } from '@/lib/steam-search';
import { useAction } from '@/lib/use-action';
import styles from './members.module.css';

type Friends = FriendList | { kind: 'loading' } | { kind: 'failed' };

type Lookup =
  | { kind: 'searching' }
  | { kind: 'found'; profile: SteamProfile }
  | { kind: 'failed'; message: string };

interface AddMemberFormProps {
  familyId: string;
  members: Member[];
}

export function AddMemberForm({ familyId, members }: AddMemberFormProps) {
  const router = useRouter();
  const friends = useFriends();
  const [search, setSearch] = useState('');
  const { lookup, lookUp, clearLookup } = useLookup();
  const [addingId, setAddingId] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const id = useId();

  const memberIds = new Set(members.map((member) => member.steamId64));
  const text = search.trim();
  const isExact = isExactReference(text);
  const matches =
    friends.kind === 'available' && !isExact ? filterProfiles(friends.friends, text) : [];
  const canLookUp = text !== '' && matches.length === 0 && friends.kind !== 'loading';
  const shown = lookup?.kind === 'found' ? [lookup.profile] : matches;

  function changeSearch(event: ChangeEvent<HTMLInputElement>) {
    const { value } = event.target;
    setSearch(value);
    setResult(null);
    clearLookup();
    const { inputType } = event.nativeEvent as InputEvent;
    if (inputType === 'insertFromPaste' && isExactReference(value)) void lookUp(value);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (canLookUp || isExact) void lookUp(text);
  }

  function add(profile: SteamProfile) {
    setAddingId(profile.steamId64);
    setResult(null);
    void run(async () => {
      const added = await callApi<AddMemberResult>('POST', `/families/${familyId}/members`, {
        steamId64: profile.steamId64,
      });
      setResult(describeResult(added));
      setSearch('');
      clearLookup();
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className={ui.field}>
      <label htmlFor={id} className={ui.label}>
        Friend’s name or profile link
      </label>
      <input
        id={id}
        className={ui.input}
        autoComplete="off"
        spellCheck={false}
        placeholder="Name or steamcommunity.com/id/…"
        aria-describedby={`${id}-hint`}
        value={search}
        onChange={changeSearch}
      />
      <p id={`${id}-hint`} className={ui.hint}>
        {describeFriends(friends)}
      </p>

      {shown.length > 0 && (
        <ul className={styles.results} aria-label="Steam accounts">
          {shown.map((profile) => (
            <li key={profile.steamId64} className={styles.result}>
              <Avatar url={profile.avatarUrl} name={profile.displayName} size={32} />
              <span className={styles.resultName}>{profile.displayName}</span>
              {memberIds.has(profile.steamId64) ? (
                <span className={ui.hint}>Already a member</span>
              ) : (
                <button
                  type="button"
                  className={ui.button}
                  disabled={pending}
                  aria-label={`Add ${profile.displayName}`}
                  onClick={() => add(profile)}
                >
                  {pending && addingId === profile.steamId64 ? 'Adding…' : 'Add'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canLookUp && lookup?.kind !== 'found' && (
        <div className={styles.lookup}>
          {!isExact && !lookup && friends.kind === 'available' && (
            <p>None of your Steam friends matches. Is it a custom URL name?</p>
          )}
          <button type="submit" className={ui.button} disabled={lookup?.kind === 'searching'}>
            {lookup?.kind === 'searching' ? 'Looking up…' : 'Look up on Steam'}
          </button>
        </div>
      )}

      {lookup?.kind === 'failed' && (
        <p role="alert" className={ui.error}>
          {lookup.message}
        </p>
      )}
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      {result && <p role="status">{result}</p>}
    </form>
  );
}

function useFriends(): Friends {
  const [friends, setFriends] = useState<Friends>({ kind: 'loading' });
  useEffect(() => {
    callApi<FriendList>('GET', '/steam/friends').then(setFriends, () =>
      setFriends({ kind: 'failed' }),
    );
  }, []);
  return friends;
}

function useLookup() {
  const [lookup, setLookup] = useState<Lookup | null>(null);
  // An answer that arrives after the text changed must not show the wrong account.
  const latest = useRef(0);

  async function lookUp(reference: string): Promise<void> {
    const current = ++latest.current;
    setLookup({ kind: 'searching' });
    let answer: Lookup;
    try {
      const query = new URLSearchParams({ reference });
      const profile = await callApi<SteamProfile>('GET', `/steam/profile?${query}`);
      answer = { kind: 'found', profile };
    } catch (cause) {
      const message =
        cause instanceof ApiError ? cause.message : 'Something went wrong. Try again.';
      answer = { kind: 'failed', message };
    }
    if (current === latest.current) setLookup(answer);
  }

  function clearLookup() {
    latest.current++;
    setLookup(null);
  }

  return { lookup, lookUp, clearLookup };
}

function describeFriends(friends: Friends): string {
  switch (friends.kind) {
    case 'loading':
      return 'Loading your Steam friends…';
    case 'failed':
      return 'Your Steam friends could not be loaded. You can still paste a profile link.';
    case 'unavailable':
      return 'Your Steam friend list is private, so paste a profile link. To pick from your friends, make the list public in Steam’s privacy settings.';
    case 'available':
      return 'Not in your Steam friends? Open their Steam profile and paste its link here.';
  }
}

function describeResult({ membership, member }: AddMemberResult): string {
  const name = memberName(member);
  return membership === 'created' ? `Added ${name}.` : `${name} is already a member.`;
}
