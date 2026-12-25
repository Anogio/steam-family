'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AccountPicker } from '@/components/account-picker';
import { PrivateLibraryNotice } from '@/components/private-library-notice';
import ui from '@/components/ui.module.css';
import type { AddMemberResult, Member, SteamProfile } from '@/lib/api-types';
import { callApi } from '@/lib/client-api';
import { memberName } from '@/lib/library';
import { isLibraryPublic } from '@/lib/library-availability';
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
    if (!(await isLibraryPublic(profile.steamId64))) {
      setRefused(profile);
      return false;
    }
    const added = await callApi<AddMemberResult>('POST', `/families/${familyId}/members`, {
      steamId64: profile.steamId64,
    });
    setRefused(null);
    setResult(describeResult(added));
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
              if (await isLibraryPublic(refused.steamId64)) setRefused(null);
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

function describeResult({ membership, member }: AddMemberResult): string {
  const name = memberName(member);
  return membership === 'created' ? `Added ${name}.` : `${name} is already a member.`;
}
