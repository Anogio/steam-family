import type { LibraryAvailability } from '@steam-family/api-types';
import { callApi } from './client-api';

export async function isLibraryPublic(steamId64: string): Promise<boolean> {
  const { kind } = await callApi<LibraryAvailability>(
    'GET',
    `/steam/accounts/${steamId64}/library-availability`,
  );
  return kind === 'available';
}
