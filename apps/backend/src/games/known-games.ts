import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../shared/errors.ts';
import { SteamGateway } from '../steam/application/steam-gateway.ts';
import { GamesRepository } from './games.repository.ts';

/** The games that tags and comments can refer to. */
@Injectable()
export class KnownGames {
  constructor(
    private readonly games: GamesRepository,
    private readonly steam: SteamGateway,
  ) {}

  /** Saves a game that nobody owns yet, such as one from a wishlist. */
  async ensureKnown(appid: number): Promise<void> {
    if (await this.games.exists(appid)) return;
    const [offer] = await this.steam.getStoreOffers([appid]);
    if (!offer?.isGame) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found');
    }
    await this.games.add(offer);
  }
}
