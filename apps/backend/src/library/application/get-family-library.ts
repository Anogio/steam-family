import { HttpStatus, Injectable } from '@nestjs/common';
import type { Game, GamePage, Member } from '@steam-family/api-types';
import { AppError } from '../../shared/errors.ts';
import { deriveLibraryState } from '../domain/library-state.ts';
import { LibraryRepository } from '../infrastructure/library.repository.ts';
import type { GameSearch } from './game-search.ts';

const DISCOVERED_GAMES = 3;

@Injectable()
export class GetFamilyLibrary {
  constructor(private readonly library: LibraryRepository) {}

  async listMembers(familyId: string): Promise<Member[]> {
    const members = await this.library.listMembers(familyId);
    return members.map((member) => ({
      ...member,
      libraryState: deriveLibraryState(member.lastSyncStatus, member.library),
    }));
  }

  /** What a member finds in the library, up to 100 games at a time unless there is a limit. */
  searchGames(
    familyId: string,
    steamAccountId: string,
    { sort, unplayedByMe, ownedByMe, ...search }: GameSearch,
    limit?: number,
  ): Promise<GamePage> {
    return this.library.findGames(familyId, {
      ...search,
      sort: sort === 'my_playtime_desc' ? { playedBy: steamAccountId } : sort,
      unplayedBy: unplayedByMe ? steamAccountId : undefined,
      ownedBy: ownedByMe ? steamAccountId : undefined,
      limit,
    });
  }

  /** Random games that the family recommends to a member who never played them. */
  discoverGames(familyId: string, steamAccountId: string, seed: number): Promise<GamePage> {
    return this.library.findGames(familyId, {
      recommended: true,
      unplayedBy: steamAccountId,
      sort: { seed },
      offset: 0,
      limit: DISCOVERED_GAMES,
    });
  }

  /** Leaves out those that are not in the library. */
  async listGames(familyId: string, appids: number[]): Promise<Game[]> {
    if (appids.length === 0) return [];
    const { games } = await this.library.findGames(familyId, {
      appids,
      sort: 'playtime_desc',
      offset: 0,
      limit: appids.length,
    });
    return games;
  }

  async getGame(familyId: string, appid: number): Promise<Game> {
    const [game] = await this.listGames(familyId, [appid]);
    if (!game) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found in this library');
    }
    return game;
  }
}
