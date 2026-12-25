import { HttpStatus, Injectable } from '@nestjs/common';
import type { Game, GamePage, Member } from '@steam-family/api-types';
import { AppError } from '../../shared/errors.ts';
import { deriveLibraryState } from '../domain/library-state.ts';
import { type GameQuery, LibraryRepository } from '../infrastructure/library.repository.ts';

@Injectable()
export class GetFamilyLibrary {
  constructor(private readonly library: LibraryRepository) {}

  async listMembers(familyId: string): Promise<Member[]> {
    const members = await this.library.listMembers(familyId);
    return members.map((member) => ({
      ...member,
      libraryState: deriveLibraryState(member.lastSyncStatus, member.snapshot),
    }));
  }

  findGames(familyId: string, query: GameQuery): Promise<GamePage> {
    return this.library.findGames(familyId, query);
  }

  async getGame(familyId: string, appid: number): Promise<Game> {
    const { games } = await this.library.findGames(familyId, {
      appid,
      sort: 'playtime_desc',
      offset: 0,
    });
    const [game] = games;
    if (!game) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found in this library');
    }
    return game;
  }
}
