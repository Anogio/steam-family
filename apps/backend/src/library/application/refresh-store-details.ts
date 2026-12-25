import { Injectable, Logger } from '@nestjs/common';
import { GamesRepository } from '../../games/games.repository.ts';
import { describeError } from '../../shared/errors.ts';
import { type Patience, SteamGateway } from '../../steam/application/steam-gateway.ts';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const GAMES_PER_REQUEST = 100;

/** Keeps what the store says about games up to date, such as their cover. */
@Injectable()
export class RefreshStoreDetails {
  private readonly logger = new Logger(RefreshStoreDetails.name);

  constructor(
    private readonly steam: SteamGateway,
    private readonly games: GamesRepository,
  ) {}

  /** Best effort: the library works without covers, and the next call carries on from here. */
  async execute(patience: Patience): Promise<void> {
    try {
      const appids = await this.games.listWithStaleStoreDetails(new Date(Date.now() - MAX_AGE_MS));
      // One request at a time: the store soon refuses more.
      for (let start = 0; start < appids.length; start += GAMES_PER_REQUEST) {
        const batch = appids.slice(start, start + GAMES_PER_REQUEST);
        await this.games.saveStoreDetails(batch, await this.steam.getStoreDetails(batch, patience));
      }
    } catch (error) {
      this.logger.warn({ event: 'store_details_refresh_failed', reason: describeError(error) });
    }
  }
}
