/** Remembers values for a while, in this process only. */
export class ExpiringCache<K, V> {
  private readonly entries = new Map<K, { value: V; expiresAt: number }>();

  constructor(private readonly maxAgeMs: number) {}

  get(key: K): V | undefined {
    const entry = this.entries.get(key);
    return entry && entry.expiresAt > Date.now() ? entry.value : undefined;
  }

  set(key: K, value: V): void {
    this.deleteExpired();
    // Deleting first keeps the entries in the order in which they expire.
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: Date.now() + this.maxAgeMs });
  }

  clear(): void {
    this.entries.clear();
  }

  private deleteExpired(): void {
    for (const [key, { expiresAt }] of this.entries) {
      if (expiresAt > Date.now()) return;
      this.entries.delete(key);
    }
  }
}
