'use client';

import type { Family } from '@steam-family/api-types';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type PointerEvent, useEffect, useId, useRef } from 'react';
import styles from './family-switcher.module.css';

/** Long enough to cross the gap between the button and the list. */
const CLOSE_DELAY_MS = 200;

interface FamilySwitcherProps {
  families: Family[];
  current: Family;
}

export function FamilySwitcher({ families, current }: FamilySwitcherProps) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const closing = useRef<number>(undefined);
  // Switching keeps the page: from the tags of one family to the tags of another.
  const page = usePathname().slice(`/families/${current.id}`.length);

  useEffect(() => () => window.clearTimeout(closing.current), []);

  const isOpen = () => list.current?.matches(':popover-open') ?? false;
  const close = () => list.current?.hidePopover();

  function openOnHover(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(closing.current);
    if (!isOpen()) list.current?.showPopover();
  }

  function closeAfterHover(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(closing.current);
    closing.current = window.setTimeout(close, CLOSE_DELAY_MS);
  }

  return (
    <div className={styles.switcher} onPointerEnter={openOnHover} onPointerLeave={closeAfterHover}>
      <button
        type="button"
        className={styles.current}
        popoverTarget={id}
        onClick={(event) => {
          // Hovering has just opened the list, so a mouse click must not close it again.
          const { pointerType } = event.nativeEvent as globalThis.PointerEvent;
          if (pointerType === 'mouse' && isOpen()) event.preventDefault();
        }}
      >
        <span className={styles.name}>{current.name}</span>
        <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth={2} />
        </svg>
      </button>
      <div ref={list} id={id} popover="auto" className={styles.list}>
        <nav aria-label="Your families">
          <ul className={styles.families}>
            {families.map((family) => (
              <li key={family.id}>
                <Link
                  href={`/families/${family.id}${page}`}
                  className={styles.item}
                  aria-current={family.id === current.id ? 'true' : undefined}
                  onClick={close}
                >
                  {family.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={`/families/new?from=${current.id}`}
            className={`${styles.item} ${styles.create}`}
            onClick={close}
          >
            New family
          </Link>
        </nav>
      </div>
    </div>
  );
}
