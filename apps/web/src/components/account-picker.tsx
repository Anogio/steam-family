'use client';

import type { FriendList, SteamProfile } from '@steam-family/api-types';
import { type ChangeEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { ApiError, callApi } from '@/lib/client-api';
import { filterProfiles, isExactReference } from '@/lib/steam-search';
import { useAction } from '@/lib/use-action';
import styles from './account-picker.module.css';
import { Avatar } from './avatar';
import ui from './ui.module.css';

type Friends = FriendList | { kind: 'loading' } | { kind: 'failed' };

type Lookup =
  | { kind: 'searching' }
  | { kind: 'found'; profile: SteamProfile }
  | { kind: 'failed'; message: string };

interface AccountPickerProps {
  /** SteamID64s that cannot be picked, because they already are. */
  pickedIds: ReadonlySet<string>;
  pickedLabel: string;
  /** SteamID64s whose library is known not to be public. */
  privateIds: ReadonlySet<string>;
  /** Resolves to whether the account was accepted, which ends the search. */
  onPick: (profile: SteamProfile) => Promise<boolean>;
}

/** Contains no form element, so that it can be part of one. */
export function AccountPicker({ pickedIds, pickedLabel, privateIds, onPick }: AccountPickerProps) {
  const friends = useFriends();
  const [search, setSearch] = useState('');
  const { lookup, lookUp, clearLookup } = useLookup();
  const [pickingId, setPickingId] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const id = useId();

  const text = search.trim();
  const isExact = isExactReference(text);
  const matches =
    friends.kind === 'available' && !isExact ? filterProfiles(friends.friends, text) : [];
  const shown = lookup?.kind === 'found' ? [lookup.profile] : matches;
  const canLookUp = text !== '' && shown.length === 0 && (isExact || friends.kind !== 'loading');

  function changeSearch(event: ChangeEvent<HTMLInputElement>) {
    const { value } = event.target;
    setSearch(value);
    clearLookup();
    const { inputType } = event.nativeEvent as InputEvent;
    if (inputType === 'insertFromPaste' && isExactReference(value)) void lookUp(value);
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    // Enter would submit the surrounding form.
    event.preventDefault();
    if (canLookUp) void lookUp(text);
  }

  function pick(profile: SteamProfile) {
    setPickingId(profile.steamId64);
    void run(async () => {
      if (!(await onPick(profile))) return;
      setSearch('');
      clearLookup();
    });
  }

  const hasNoFriendList = friends.kind === 'unavailable' || friends.kind === 'failed';

  return (
    <div className={ui.field}>
      {hasNoFriendList && <FriendsNotice reason={friends.kind} />}
      <label htmlFor={id} className={ui.label}>
        {hasNoFriendList ? 'Steam profile link' : 'Friend’s name or profile link'}
      </label>
      <input
        id={id}
        className={ui.input}
        autoComplete="off"
        spellCheck={false}
        placeholder={
          hasNoFriendList ? 'steamcommunity.com/id/…' : 'Name or steamcommunity.com/id/…'
        }
        aria-describedby={hasNoFriendList ? undefined : `${id}-hint`}
        value={search}
        onChange={changeSearch}
        onKeyDown={handleKey}
      />
      {!hasNoFriendList && (
        <p id={`${id}-hint`} className={ui.hint}>
          {friends.kind === 'loading'
            ? 'Loading your Steam friends…'
            : 'Not in your Steam friends? Open their Steam profile and paste its link here.'}
        </p>
      )}

      {shown.length > 0 && (
        <ul className={styles.results} aria-label="Steam accounts">
          {shown.map((profile) => (
            <li key={profile.steamId64} className={styles.result}>
              <Avatar url={profile.avatarUrl} name={profile.displayName} size={32} />
              <span className={styles.name}>{profile.displayName}</span>
              {privateIds.has(profile.steamId64) && (
                <span className={styles.private}>Not public</span>
              )}
              {pickedIds.has(profile.steamId64) ? (
                <span className={ui.hint}>{pickedLabel}</span>
              ) : (
                <button
                  type="button"
                  className={ui.button}
                  disabled={pending || privateIds.has(profile.steamId64)}
                  aria-label={`Add ${profile.displayName}`}
                  onClick={() => pick(profile)}
                >
                  {pending && pickingId === profile.steamId64 ? 'Checking…' : 'Add'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canLookUp && (
        <div className={styles.lookup}>
          {!isExact && !lookup && friends.kind === 'available' && (
            <p>None of your Steam friends matches. Is it a custom URL name?</p>
          )}
          <button
            type="button"
            className={ui.button}
            disabled={lookup?.kind === 'searching'}
            onClick={() => lookUp(text)}
          >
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
    </div>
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

function FriendsNotice({ reason }: { reason: 'unavailable' | 'failed' }) {
  return (
    <div role="status" className={styles.notice}>
      <p className={styles.noticeTitle}>
        {reason === 'unavailable'
          ? 'We can’t see your Steam friends'
          : 'Your Steam friends could not be loaded'}
      </p>
      <p>You can still add anyone: open their Steam profile and paste its link below.</p>
      {reason === 'unavailable' && (
        <p className={ui.hint}>
          To pick from your friends instead, set “My profile” and “Friends list” to Public in
          Steam’s privacy settings, then reload this page.
        </p>
      )}
    </div>
  );
}
