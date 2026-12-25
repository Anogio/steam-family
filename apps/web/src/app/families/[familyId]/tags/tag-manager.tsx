'use client';

import type { Tag } from '@steam-family/api-types';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmButton } from '@/components/confirm-button';
import { NameForm } from '@/components/name-form';
import ui from '@/components/ui.module.css';
import { callApi } from '@/lib/client-api';
import { pluralize } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import styles from '../members/members.module.css';

export function TagManager({ familyId, tags }: { familyId: string; tags: Tag[] }) {
  const router = useRouter();
  const path = `/families/${familyId}/tags`;
  return (
    <>
      <NameForm
        label="New tag"
        submitLabel="Create tag"
        pendingLabel="Creating…"
        placeholder="Couch co-op"
        maxLength={40}
        clearOnSuccess
        onSubmit={async (name) => {
          await callApi('POST', path, { name });
          router.refresh();
        }}
      />
      {tags.length > 0 && (
        <ul className={styles.list}>
          {tags.map((tag) => (
            <TagRow key={tag.id} path={`${path}/${tag.id}`} tag={tag} />
          ))}
        </ul>
      )}
    </>
  );
}

function TagRow({ path, tag }: { path: string; tag: Tag }) {
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const { pending, error, run } = useAction();

  if (renaming) {
    return (
      <li className={styles.member}>
        <div className={styles.text}>
          <NameForm
            label={`New name for ${tag.name}`}
            hideLabel
            autoFocus
            submitLabel="Save"
            pendingLabel="Saving…"
            maxLength={40}
            initialValue={tag.name}
            onSubmit={async (name) => {
              await callApi('PATCH', path, { name });
              setRenaming(false);
              router.refresh();
            }}
          />
        </div>
        <button type="button" className={ui.button} onClick={() => setRenaming(false)}>
          Cancel
        </button>
      </li>
    );
  }
  return (
    <li className={styles.member}>
      <div className={styles.text}>
        <p className={styles.name}>{tag.name}</p>
        <p className={ui.hint}>{pluralize(tag.gameCount, 'game')}</p>
        {error && (
          <p role="alert" className={ui.error}>
            {error}
          </p>
        )}
      </div>
      <button type="button" className={ui.button} onClick={() => setRenaming(true)}>
        Rename
      </button>
      <ConfirmButton
        label="Delete"
        confirmLabel={`Delete ${tag.name}`}
        pending={pending}
        onConfirm={() =>
          run(async () => {
            await callApi('DELETE', path);
            router.refresh();
          })
        }
      />
    </li>
  );
}
