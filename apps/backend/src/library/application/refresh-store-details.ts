import { Injectable, Logger } from '@nestjs/common';
import { GamesRepository } from '../../games/games.repository.ts';
import { describeError } from '../../shared/errors.ts';
import { SteamGateway } from '../../steam/application/steam-gateway.ts';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const GAMES_PER_REQUEST = 100;
const MAX_CONCURRENT_REQUESTS = 4;

/** Keeps what the store says about games up to date, such as their cover. */
@Injectable()
export class RefreshStoreDetails {
  private readonly logger = new Logger(RefreshStoreDetails.name);

  constructor(
    private readonly steam: SteamGateway,
    private readonly games: GamesRepository,
  ) {}

  /** Best effort: the library works without covers. */
  async execute(): Promise<void> {
    try {
      const appids = await this.games.listWithStaleStoreDetails(new Date(Date.now() - MAX_AGE_MS));
      const batches = Array.from(
        { length: Math.ceil(appids.length / GAMES_PER_REQUEST) },
        (_, index) => appids.slice(index * GAMES_PER_REQUEST, (index + 1) * GAMES_PER_REQUEST),
      );
      for (let start = 0; start < batches.length; start += MAX_CONCURRENT_REQUESTS) {
        const group = batches.slice(start, start + MAX_CONCURRENT_REQUESTS);
        await Promise.all(group.map((batch) => this.refresh(batch)));
      }
    } catch (error) {
      this.logger.warn({ event: 'store_details_refresh_failed', reason: describeError(error) });
    }
  }

  private async refresh(appids: number[]): Promise<void> {
    await this.games.saveStoreDetails(appids, await this.steam.getStoreDetails(appids));
  }
}
