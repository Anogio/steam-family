import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { type FamilyMember, GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { uuidPipe, ZodPipe } from '../shared/validation.ts';
import {
  type AddMemberResult,
  FamiliesService,
  type MemberCollection,
} from './families.service.ts';
import { FamilyAccessGuard } from './family-access.guard.ts';

const addMemberSchema = z.object(
  { steamId64: z.string({ error: 'steamId64 must be a string' }).trim() },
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
  list(@Param('familyId') familyId: string): Promise<FamilyMember[]> {
    return this.library.listMembers(familyId);
  }

  @Post()
  async add(
    @Param('familyId') familyId: string,
    @Body(new ZodPipe(addMemberSchema)) body: z.infer<typeof addMemberSchema>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AddMemberResult> {
    const result = await this.families.addMember(familyId, body.steamId64);
    if (result.membership === 'already_member') response.status(HttpStatus.OK);
    return result;
  }

  @Post(':steamAccountId/collection')
  @HttpCode(HttpStatus.OK)
  collect(
    @Param('familyId') familyId: string,
    @Param('steamAccountId', uuidPipe) steamAccountId: string,
  ): Promise<MemberCollection> {
    return this.families.collectMember(familyId, steamAccountId);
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
