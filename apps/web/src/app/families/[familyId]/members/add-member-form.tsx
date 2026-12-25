'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AccountPicker } from '@/components/account-picker';
import type { AddMemberResult, Member, SteamProfile } from '@/lib/api-types';
import { callApi } from '@/lib/client-api';
import { memberName } from '@/lib/library';

interface AddMemberFormProps {
  familyId: string;
  members: Member[];
}

export function AddMemberForm({ familyId, members }: AddMemberFormProps) {
  const router = useRouter();
  const [result, setResult] = useState<string | null>(null);

  async function add({ steamId64 }: SteamProfile) {
    setResult(null);
    const added = await callApi<AddMemberResult>('POST', `/families/${familyId}/members`, {
      steamId64,
    });
    setResult(describeResult(added));
    router.refresh();
  }

  return (
    <>
      <AccountPicker
        pickedIds={new Set(members.map((member) => member.steamId64))}
        pickedLabel="Already a member"
        onPick={add}
      />
      {result && <p role="status">{result}</p>}
    </>
  );
}

function describeResult({ membership, member }: AddMemberResult): string {
  const name = memberName(member);
  return membership === 'created' ? `Added ${name}.` : `${name} is already a member.`;
}
