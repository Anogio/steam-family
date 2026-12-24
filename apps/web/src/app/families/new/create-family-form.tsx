'use client';

import { useRouter } from 'next/navigation';
import { NameForm } from '@/components/name-form';
import type { Family } from '@/lib/api-types';
import { callApi } from '@/lib/client-api';

export function CreateFamilyForm() {
  const router = useRouter();
  return (
    <NameForm
      label="Family name"
      submitLabel="Create family"
      pendingLabel="Collecting your library…"
      maxLength={60}
      onSubmit={async (name) => {
        const family = await callApi<Family>('POST', '/families', { name });
        router.push(`/families/${family.id}`);
      }}
    />
  );
}
