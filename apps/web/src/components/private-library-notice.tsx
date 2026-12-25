import styles from './private-library-notice.module.css';
import ui from './ui.module.css';

interface PrivateLibraryNoticeProps {
  name: string;
  isChecking: boolean;
  onCheckAgain: () => void;
}

export function PrivateLibraryNotice({
  name,
  isChecking,
  onCheckAgain,
}: PrivateLibraryNoticeProps) {
  return (
    <div role="alert" className={styles.notice}>
      <div>
        <p className={styles.title}>{name}’s library is not public</p>
        <p>
          Ask {name} to set both “My profile” and “Game details” to Public in Steam’s privacy
          settings, then check again.
        </p>
      </div>
      <button type="button" className={ui.button} disabled={isChecking} onClick={onCheckAgain}>
        {isChecking ? 'Checking…' : 'Check again'}
      </button>
    </div>
  );
}
