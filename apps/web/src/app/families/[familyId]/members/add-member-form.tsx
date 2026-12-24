'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useId, useState } from 'react';
import ui from '@/components/ui.module.css';
import type { AddMemberResult } from '@/lib/api-types';
import { callApi } from '@/lib/client-api';
import { pluralize } from '@/lib/format';
import { memberName } from '@/lib/library';
import { useAction } from '@/lib/use-action';

export function AddMemberForm({ familyId }: { familyId: string }) {
  const router = useRouter();
  const [steamId64, setSteamId64] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    void run(async () => {
      const added = await callApi<AddMemberResult>('POST', `/families/${familyId}/members`, {
        steamId64,
      });
      setResult(describeResult(added));
      setSteamId64('');
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className={ui.field}>
      <label htmlFor={id} className={ui.label}>
        SteamID64
      </label>
      <div className={ui.row}>
        <input
          id={id}
          className={ui.input}
          inputMode="numeric"
          autoComplete="off"
          placeholder="7656119…"
          aria-describedby={`${id}-hint`}
          value={steamId64}
          onChange={(event) => setSteamId64(event.target.value)}
          required
        />
        <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={pending}>
          {pending ? 'Collecting library…' : 'Add account'}
        </button>
      </div>
      <p id={`${id}-hint`} className={ui.hint}>
        This 17-digit number appears in Steam under Account details, below the account name.
      </p>
      {error && (
        <p role="alert" className={ui.error}>
          {error}
        </p>
      )}
      {result && <p role="status">{result}</p>}
    </form>
  );
}

function describeResult({ membership, member, collection }: AddMemberResult): string {
  const name = memberName(member);
  if (membership === 'already_member') return `${name} is already a member.`;
  switch (collection?.kind) {
    case 'success':
      return `Added ${name} with ${pluralize(member.snapshot?.gameCount ?? 0, 'game')}.`;
    case 'unavailable':
      return `Added ${name}, but their library is private. They can make “Game details” public in Steam’s privacy settings.`;
    case 'already_running':
      return `Added ${name}. Their library is being collected right now.`;
    default:
      return `Added ${name}, but Steam did not return their library. We will try again tomorrow.`;
  }
}
