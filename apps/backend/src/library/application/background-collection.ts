import { type BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import { CollectLibraries } from './collect-libraries.ts';

/**
 * Collects without making the caller wait. Nothing is persisted about pending work: if the process
 * dies, the account stays unsynced and the next daily collection picks it up.
 */
@Injectable()
export class BackgroundCollection implements BeforeApplicationShutdown {
  private readonly running = new Map<string, Promise<unknown>>();

  constructor(private readonly collectLibraries: CollectLibraries) {}

  start(steamAccountId: string): void {
    if (this.running.has(steamAccountId)) return;
    const collection = this.collectLibraries
      .collectOne(steamAccountId)
      .finally(() => this.running.delete(steamAccountId));
    this.running.set(steamAccountId, collection);
  }

  isRunning(steamAccountId: string): boolean {
    return this.running.has(steamAccountId);
  }

  async whenIdle(): Promise<void> {
    await Promise.all(this.running.values());
  }

  /** The database pools close in the next shutdown phase. */
  beforeApplicationShutdown(): Promise<void> {
    return this.whenIdle();
  }
}
