import styles from './loadingIndicator.module.css';

export default function LoadingIndicator({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className={styles.overlay} role="status" aria-live="polite" aria-busy="true">
      <div className={styles.spinner} />
      {message && <p className={styles.message}>{message}</p>}
    </div>
  );
}
