import ui from '@/components/ui.module.css';
import styles from './library.module.css';

interface DiscoverBarProps {
  isDiscovering: boolean;
  /** `false` when the user's own playtime is unknown. */
  canDiscover: boolean;
  onDiscover: () => void;
  onLeave: () => void;
}

export function DiscoverBar({ isDiscovering, canDiscover, onDiscover, onLeave }: DiscoverBarProps) {
  return (
    <div className={styles.discover}>
      <button
        type="button"
        className={`${ui.button} ${ui.primary} ${styles.discoverButton}`}
        disabled={!canDiscover}
        onClick={onDiscover}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4.5" fill="currentColor" />
          <g className={styles.pips}>
            <circle cx="8" cy="8" r="1.7" />
            <circle cx="16" cy="8" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="8" cy="16" r="1.7" />
            <circle cx="16" cy="16" r="1.7" />
          </g>
        </svg>
        Discover
      </button>
      <p className={ui.hint}>
        {canDiscover
          ? 'Unplayed games that your family recommends'
          : 'Not available, because your playtime is not shared'}
      </p>
      {isDiscovering && (
        <button type="button" className={styles.clear} onClick={onLeave}>
          Show all games
        </button>
      )}
    </div>
  );
}
