import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { Member } from '@steam-family/api-types';
import { z } from 'zod';
import { GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { steamId64Schema, uuidPipe, ZodPipe } from '../shared/validation.ts';
import { FamiliesService } from './families.service.ts';
import { FamilyAccessGuard } from './family-access.guard.ts';

const addMemberSchema = z.object(
  { steamId64: steamId64Schema },
  { error: 'steamId64 is required' },
);

@Controller('families/:familyId/members')
@UseGuards(FamilyAccessGuard)
export class MembersController {
  constructor(
    private readonly families: FamiliesService,
    private readonly library: GetFamilyLibrary,
  ) {}

  @Get()
  list(@Param('familyId') familyId: string): Promise<Member[]> {
    return this.library.listMembers(familyId);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  add(
    @Param('familyId') familyId: string,
    @Body(new ZodPipe(addMemberSchema)) body: z.infer<typeof addMemberSchema>,
  ): Promise<void> {
    return this.families.addMember(familyId, body.steamId64);
  }

  @Delete(':steamAccountId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('familyId') familyId: string,
    @Param('steamAccountId', uuidPipe) steamAccountId: string,
  ): Promise<void> {
    return this.families.removeMember(familyId, steamAccountId);
  }
}
