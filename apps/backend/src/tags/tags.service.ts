import { HttpStatus, Injectable } from '@nestjs/common';
import type { Tag } from '@steam-family/api-types';
import { GamesRepository } from '../games/games.repository.ts';
import { AppError } from '../shared/errors.ts';
import { TagsRepository } from './tags.repository.ts';

@Injectable()
export class TagsService {
  constructor(
    private readonly tags: TagsRepository,
    private readonly games: GamesRepository,
  ) {}

  list(familyId: string): Promise<Tag[]> {
    return this.tags.list(familyId);
  }

  create(familyId: string, name: string, userId: string): Promise<Tag> {
    return this.tags.create(familyId, name, userId);
  }

  async rename(familyId: string, tagId: string, name: string): Promise<void> {
    if (!(await this.tags.rename(familyId, tagId, name))) throw tagNotFound();
  }

  async delete(familyId: string, tagId: string): Promise<void> {
    if (!(await this.tags.delete(familyId, tagId))) throw tagNotFound();
  }

  async assign(familyId: string, tagId: string, appid: number): Promise<void> {
    if (!(await this.tags.belongsToFamily(familyId, tagId))) throw tagNotFound();
    if (!(await this.games.exists(appid))) {
      throw new AppError(HttpStatus.NOT_FOUND, 'GAME_NOT_FOUND', 'Game not found');
    }
    if (!(await this.tags.assign(tagId, appid))) throw tagNotFound();
  }

  async unassign(familyId: string, tagId: string, appid: number): Promise<void> {
    if (!(await this.tags.belongsToFamily(familyId, tagId))) throw tagNotFound();
    await this.tags.unassign(tagId, appid);
  }
}

function tagNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'TAG_NOT_FOUND', 'Tag not found');
}
