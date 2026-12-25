'use client';

import type { Family } from '@steam-family/api-types';
import { useRouter } from 'next/navigation';
import { ConfirmButton } from '@/components/confirm-button';
import { NameForm } from '@/components/name-form';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { useAction } from '@/lib/use-action';

export function FamilySettings({ family }: { family: Family }) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const path = `/families/${family.id}`;

  return (
    <>
      <NameForm
        label="Family name"
        submitLabel="Rename"
        pendingLabel="Renaming…"
        maxLength={60}
        initialValue={family.name}
        onSubmit={async (name) => {
          await callApi('PATCH', path, { name });
          router.refresh();
        }}
      />
      <div className={ui.field}>
        <p className={ui.hint}>
          Deleting the family removes it, its members list and its tags for everyone.
        </p>
        <div>
          <ConfirmButton
            label="Delete family"
            confirmLabel={`Delete ${family.name}`}
            pending={pending}
            onConfirm={() =>
              run(async () => {
                await callApi('DELETE', path);
                router.replace('/');
              })
            }
          />
        </div>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
      </div>
    </>
  );
}
