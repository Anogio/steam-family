import type { CurrentUser, Family, GamePage, Member, NotePage, Tag } from '@steam-family/api-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { backendUrl } from './backend-url';
import { type GameQuery, gamesPath } from './library';

async function request(path: string): Promise<Response> {
  const cookieStore = await cookies();
  return fetch(new URL(path, backendUrl()), {
    headers: { cookie: cookieStore.toString() },
    cache: 'no-store',
  });
}

async function get<T>(path: string): Promise<T> {
  const response = await request(path);
  if (response.status === 401) redirect('/');
  if (response.status === 404 || response.status === 400) notFound();
  if (!response.ok) throw new Error(`The API answered ${path} with HTTP ${response.status}`);
  return response.json();
}

/** For the login page, where being signed out is normal. */
export async function findCurrentUser(): Promise<CurrentUser | null> {
  const response = await request('/auth/me');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`The API answered /auth/me with HTTP ${response.status}`);
  return response.json();
}

// `cache` lets a layout and its page share one request.
export const getCurrentUser = cache(() => get<CurrentUser>('/auth/me'));
export const getFamilies = cache(() => get<Family[]>('/families'));
export const getFamily = cache((id: string) => get<Family>(`/families/${encodeURIComponent(id)}`));
export const getMembers = (id: string) =>
  get<Member[]>(`/families/${encodeURIComponent(id)}/members`);
export const getGames = (id: string, query: GameQuery) => get<GamePage>(gamesPath(id, query));
export const getNotes = (id: string) => get<NotePage>(`/families/${encodeURIComponent(id)}/notes`);
export const getTags = (id: string) => get<Tag[]>(`/families/${encodeURIComponent(id)}/tags`);
