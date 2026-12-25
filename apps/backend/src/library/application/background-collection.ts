import { type BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import { CollectLibraries } from './collect-libraries.ts';

/** Below the size of the lock pool, so that a large family never times out waiting for a lock. */
const MAX_CONCURRENT_COLLECTIONS = 4;

/**
 * Collects without making the caller wait. Nothing is persisted about pending work: if the process
 * dies, the account stays unsynced and the next daily collection picks it up.
 */
@Injectable()
export class BackgroundCollection implements BeforeApplicationShutdown {
  private readonly queue: string[] = [];
  /** Queued or being collected. */
  private readonly pending = new Set<string>();
  private readonly workers = new Set<Promise<void>>();
  private activeWorkers = 0;

  constructor(private readonly collectLibraries: CollectLibraries) {}

  start(steamAccountId: string): void {
    if (this.pending.has(steamAccountId)) return;
    this.pending.add(steamAccountId);
    this.queue.push(steamAccountId);
    if (this.activeWorkers === MAX_CONCURRENT_COLLECTIONS) return;
    this.activeWorkers++;
    const worker = this.work().finally(() => this.workers.delete(worker));
    this.workers.add(worker);
  }

  isRunning(steamAccountId: string): boolean {
    return this.pending.has(steamAccountId);
  }

  async whenIdle(): Promise<void> {
    await Promise.all(this.workers);
  }

  /** The database pools close in the next shutdown phase. */
  beforeApplicationShutdown(): Promise<void> {
    return this.whenIdle();
  }

  private async work(): Promise<void> {
    for (let id = this.queue.shift(); id !== undefined; id = this.queue.shift()) {
      await this.collectLibraries.collectOne(id);
      this.pending.delete(id);
    }
    this.activeWorkers--;
  }
}
