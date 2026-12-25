import { usePathname, useSearchParams } from 'next/navigation';
import { type LibraryState, libraryParameters, parseLibraryState } from './library';

/**
 * What the library shows, kept in the address so that the back button, a reload and a shared link
 * all work. Changes don't go through the router, which would load the page again.
 */
export function useLibraryUrl() {
  const pathname = usePathname();
  const state = parseLibraryState(useSearchParams());

  function update(change: Partial<LibraryState>, history: 'push' | 'replace' = 'push') {
    // The address, unlike `state`, is never behind when several changes follow each other.
    const current = parseLibraryState(new URLSearchParams(window.location.search));
    const parameters = libraryParameters({ ...current, ...change }).toString();
    const url = parameters ? `${pathname}?${parameters}` : pathname;
    if (history === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
  }

  return { state, update };
}
