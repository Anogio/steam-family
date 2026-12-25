'use client';

import type { Member, SteamProfile } from '@steam-family/api-types';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AccountPicker } from '@/components/account-picker';
import { PrivateLibraryNotice } from '@/components/private-library-notice';
import ui from '@/components/ui.module.css';
import { ApiError, callApi } from '@/lib/client-api';
import { useAction } from '@/lib/use-action';

interface AddMemberFormProps {
  familyId: string;
  members: Member[];
}

export function AddMemberForm({ familyId, members }: AddMemberFormProps) {
  const router = useRouter();
  const [result, setResult] = useState<string | null>(null);
  const [refused, setRefused] = useState<SteamProfile | null>(null);
  const { pending, error, run } = useAction();

  async function add(profile: SteamProfile): Promise<boolean> {
    setResult(null);
    try {
      await callApi('POST', `/families/${familyId}/members`, { steamId64: profile.steamId64 });
    } catch (cause) {
      if (!(cause instanceof ApiError && cause.code === 'LIBRARY_NOT_PUBLIC')) throw cause;
      setRefused(profile);
      return false;
    }
    setRefused(null);
    setResult(`Added ${profile.displayName}.`);
    router.refresh();
    return true;
  }

  return (
    <>
      <AccountPicker
        pickedIds={new Set(members.map((member) => member.steamId64))}
        pickedLabel="Already a member"
        privateIds={new Set(refused && [refused.steamId64])}
        onPick={add}
      />
      {refused && (
        <PrivateLibraryNotice
          name={refused.displayName}
          isChecking={pending}
          onCheckAgain={() =>
            run(async () => {
              await add(refused);
            })
          }
        />
      )}
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      {result && <p role="status">{result}</p>}
    </>
  );
}
