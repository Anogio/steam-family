import { Injectable, Logger } from '@nestjs/common';
import { GamesRepository } from '../../games/games.repository.ts';
import { describeError } from '../../shared/errors.ts';
import { SteamContentGateway } from '../../steam/application/steam-content-gateway.ts';

/** Games grow with their updates, and Steam gives every size at once. */
@Injectable()
export class RefreshInstalledSizes {
  private readonly logger = new Logger(RefreshInstalledSizes.name);

  constructor(
    private readonly steamContent: SteamContentGateway,
    private readonly games: GamesRepository,
  ) {}

  /** Best effort: the library works without sizes. */
  async execute(): Promise<void> {
    try {
      const games = await this.games.listPurchasable();
      if (games.length === 0) return;
      await this.games.saveInstalledSizes(await this.steamContent.getInstalledSizes(games));
    } catch (error) {
      this.logger.warn({ event: 'installed_sizes_refresh_failed', reason: describeError(error) });
    }
  }
}
