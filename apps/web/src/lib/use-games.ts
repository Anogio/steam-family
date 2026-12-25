import type { Game, GamePage } from '@steam-family/api-types';
import { useEffect, useState } from 'react';
import { callApi, errorMessage } from './client-api';

/** Decided by the API. */
const PAGE_SIZE = 100;

/** What the server loaded, which is not used if `path` asks for something else. */
export interface FirstPage {
  path: string;
  page: GamePage;
}

interface LoadedGames extends GamePage {
  path: string;
  revision: number;
}

/**
 * Loads games page by page. The previous games stay available while a new `path` loads. A new
 * `revision` loads the same games again, as many as are shown.
 */
export function useGames(path: string, revision: number, first?: FirstPage) {
  const [loaded, setLoaded] = useState<LoadedGames | null>(
    first ? { ...first.page, path: first.path, revision } : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const isCurrent = loaded?.path === path && loaded.revision === revision;
  const shownCount = loaded?.path === path ? loaded.games.length : 0;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks for another try.
  useEffect(() => {
    setError(null);
    if (isCurrent) return;
    const controller = new AbortController();
    loadPages(path, shownCount, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted) setLoaded({ ...page, path, revision });
      },
      (cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      },
    );
    return () => controller.abort();
  }, [path, revision, isCurrent, shownCount, attempt]);

  async function loadMore(): Promise<void> {
    setIsLoadingMore(true);
    setError(null);
    try {
      const page = await loadPage(path, shownCount);
      setLoaded((current) =>
        current?.path === path && current.revision === revision
          ? { ...current, ...page, games: withoutDuplicates([...current.games, ...page.games]) }
          : current,
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setIsLoadingMore(false);
    }
  }

  return {
    page: loaded,
    /** Whether the page is for an earlier request. */
    isOutdated: !isCurrent,
    error,
    retry: () => setAttempt(attempt + 1),
    nextCount: loaded ? Math.min(PAGE_SIZE, loaded.matchCount - loaded.games.length) : 0,
    isLoadingMore,
    loadMore,
  };
}

function loadPage(path: string, offset: number, signal?: AbortSignal): Promise<GamePage> {
  return callApi<GamePage>('GET', `${path}&offset=${offset}`, undefined, signal);
}

async function loadPages(path: string, count: number, signal: AbortSignal): Promise<GamePage> {
  const offsets = [0];
  for (let offset = PAGE_SIZE; offset < count; offset += PAGE_SIZE) offsets.push(offset);
  const [first, ...others] = await Promise.all(
    offsets.map((offset) => loadPage(path, offset, signal)),
  );
  if (!first) throw new Error('No page was loaded');
  return {
    ...first,
    games: withoutDuplicates([first, ...others].flatMap((page) => page.games)),
  };
}

/** Another member can change tags between two requests, which moves games to another page. */
function withoutDuplicates(games: Game[]): Game[] {
  return [...new Map(games.map((game) => [game.appid, game])).values()];
}
