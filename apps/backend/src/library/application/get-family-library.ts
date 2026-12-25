import { HttpStatus, Injectable } from '@nestjs/common';
import type { Game, Library, Member, SortOrder } from '@steam-family/api-types';
import { AppError } from '../../shared/errors.ts';
import { deriveLibraryState } from '../domain/library-state.ts';
import { type GameRecord, LibraryRepository } from '../infrastructure/library.repository.ts';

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

  async getLibrary(
    familyId: string,
    options: { sort: SortOrder; tagIds: string[] },
  ): Promise<Library> {
    const [members, games] = await Promise.all([
      this.listMembers(familyId),
      this.library.listGames(familyId, options),
    ]);
    return { members, games: games.map(withDisplayName) };
  }

  async getGame(familyId: string, appid: number): Promise<Game> {
    const [game] = await this.library.listGames(familyId, {
      sort: 'playtime_desc',
      tagIds: [],
      appid,
    });
    if (!game) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found in this library');
    }
    return withDisplayName(game);
  }
}

function withDisplayName(game: GameRecord): Game {
  return { ...game, name: game.name ?? `App ${game.appid}` };
}
