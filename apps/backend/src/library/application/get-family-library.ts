import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../shared/errors.ts';
import { deriveLibraryState, type LibraryState } from '../domain/library-state.ts';
import {
  type GameRecord,
  LibraryRepository,
  type LibrarySort,
  type MemberRecord,
} from '../infrastructure/library.repository.ts';
import { BackgroundCollection } from './background-collection.ts';

export interface FamilyMember extends MemberRecord {
  libraryState: LibraryState;
  /** Whether a background collection is about to update this member's library. */
  isCollecting: boolean;
}

export interface LibraryGame extends Omit<GameRecord, 'name'> {
  /** Falls back to the AppID when Steam provides no name. */
  name: string;
}

export interface FamilyLibrary {
  /** Members whose library is unknown are listed here, so their absence below is explainable. */
  members: FamilyMember[];
  games: LibraryGame[];
}

@Injectable()
export class GetFamilyLibrary {
  constructor(
    private readonly library: LibraryRepository,
    private readonly backgroundCollection: BackgroundCollection,
  ) {}

  async listMembers(familyId: string): Promise<FamilyMember[]> {
    const members = await this.library.listMembers(familyId);
    return members.map((member) => ({
      ...member,
      libraryState: deriveLibraryState(member.lastSyncStatus, member.snapshot),
      isCollecting: this.backgroundCollection.isRunning(member.steamAccountId),
    }));
  }

  async getMember(familyId: string, steamAccountId: string): Promise<FamilyMember> {
    const members = await this.listMembers(familyId);
    const member = members.find((candidate) => candidate.steamAccountId === steamAccountId);
    if (!member) throw new AppError(HttpStatus.NOT_FOUND, 'MEMBER_NOT_FOUND', 'Member not found');
    return member;
  }

  async getLibrary(
    familyId: string,
    options: { sort: LibrarySort; tagIds: string[] },
  ): Promise<FamilyLibrary> {
    const [members, games] = await Promise.all([
      this.listMembers(familyId),
      this.library.listGames(familyId, options),
    ]);
    return { members, games: games.map(withDisplayName) };
  }

  async getGame(familyId: string, appid: number): Promise<LibraryGame> {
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

function withDisplayName(game: GameRecord): LibraryGame {
  return { ...game, name: game.name ?? `App ${game.appid}` };
}
