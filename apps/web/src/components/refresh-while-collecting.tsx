'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { Member } from '@/lib/api-types';

const REFRESH_INTERVAL_MS = 2000;

/** Reloads the page's data until the background collections are over. */
export function RefreshWhileCollecting({ members }: { members: Member[] }) {
  const router = useRouter();
  const isCollecting = members.some((member) => member.isCollecting);

  useEffect(() => {
    if (!isCollecting) return;
    const timer = setInterval(() => router.refresh(), REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isCollecting, router]);

  return null;
}
