import type { NewsItem } from '@steam-family/api-types';

export type NewsKind = NewsItem['kind'];

/** In the order in which they are offered. */
export const NEWS_KIND_LABELS: Record<NewsKind, string> = {
  games_added: 'New games',
  comment: 'Comments',
};

/** Anyone can write anything in an address, so what makes no sense is left out. */
export function parseNewsKind(value: unknown): NewsKind | undefined {
  return typeof value === 'string' && Object.hasOwn(NEWS_KIND_LABELS, value)
    ? (value as NewsKind)
    : undefined;
}

export function newsPath(familyId: string, kind: NewsKind | undefined, offset = 0): string {
  const parameters = new URLSearchParams({ offset: String(offset) });
  if (kind) parameters.set('kind', kind);
  return `/families/${encodeURIComponent(familyId)}/news?${parameters}`;
}
