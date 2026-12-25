import styles from './ui.module.css';

interface AvatarProps {
  url: string | null;
  name: string;
  size: number;
}

/** Decorative: the name is always written next to it. */
export function Avatar({ url, name, size }: AvatarProps) {
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className={`${styles.avatar} ${styles.initial}`}
        style={{ width: size, height: size }}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <img src={url} alt="" width={size} height={size} loading="lazy" className={styles.avatar} />
  );
}
