import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { appidPipe, nameSchema, uuidPipe, ZodPipe } from '../shared/validation.ts';
import type { FamilyTag } from './tags.repository.ts';
import { TagsService } from './tags.service.ts';

const tagSchema = z.object({ name: nameSchema('Tag name', 40) }, { error: 'Tag name is required' });
type TagBody = z.infer<typeof tagSchema>;

@Controller('families/:familyId/tags')
@UseGuards(FamilyAccessGuard)
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  list(@Param('familyId') familyId: string): Promise<FamilyTag[]> {
    return this.tags.list(familyId);
  }

  @Post()
  create(
    @Param('familyId') familyId: string,
    @Body(new ZodPipe(tagSchema)) body: TagBody,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FamilyTag> {
    return this.tags.create(familyId, body.name, user.userId);
  }

  @Patch(':tagId')
  @HttpCode(HttpStatus.NO_CONTENT)
  rename(
    @Param('familyId') familyId: string,
    @Param('tagId', uuidPipe) tagId: string,
    @Body(new ZodPipe(tagSchema)) body: TagBody,
  ): Promise<void> {
    return this.tags.rename(familyId, tagId, body.name);
  }

  @Delete(':tagId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('familyId') familyId: string,
    @Param('tagId', uuidPipe) tagId: string,
  ): Promise<void> {
    return this.tags.delete(familyId, tagId);
  }

  @Put(':tagId/games/:appid')
  @HttpCode(HttpStatus.NO_CONTENT)
  assign(
    @Param('familyId') familyId: string,
    @Param('tagId', uuidPipe) tagId: string,
    @Param('appid', appidPipe) appid: number,
  ): Promise<void> {
    return this.tags.assign(familyId, tagId, appid);
  }

  @Delete(':tagId/games/:appid')
  @HttpCode(HttpStatus.NO_CONTENT)
  unassign(
    @Param('familyId') familyId: string,
    @Param('tagId', uuidPipe) tagId: string,
    @Param('appid', appidPipe) appid: number,
  ): Promise<void> {
    return this.tags.unassign(familyId, tagId, appid);
  }
}
