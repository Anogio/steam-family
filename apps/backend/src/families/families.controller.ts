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
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { nameSchema, ZodPipe } from '../shared/validation.ts';
import type { FamilySummary } from './families.repository.ts';
import { FamiliesService } from './families.service.ts';
import { FamilyAccessGuard } from './family-access.guard.ts';

const familySchema = z.object(
  { name: nameSchema('Family name', 60) },
  { error: 'Family name is required' },
);
type FamilyBody = z.infer<typeof familySchema>;

const newFamilySchema = familySchema.extend({
  /** Accounts that join together with the creator. */
  steamId64s: z
    .array(z.string({ error: 'steamId64s must contain strings' }), {
      error: 'steamId64s must be a list',
    })
    .max(50, 'Add 50 accounts or fewer at once')
    .default([]),
});

@Controller('families')
export class FamiliesController {
  constructor(private readonly families: FamiliesService) {}

  @Post()
  create(
    @Body(new ZodPipe(newFamilySchema)) body: z.infer<typeof newFamilySchema>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FamilySummary> {
    return this.families.create(body.name, user, body.steamId64s);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<FamilySummary[]> {
    return this.families.list(user.steamAccountId);
  }

  @Get(':familyId')
  @UseGuards(FamilyAccessGuard)
  get(@Param('familyId') familyId: string): Promise<FamilySummary> {
    return this.families.get(familyId);
  }

  @Patch(':familyId')
  @UseGuards(FamilyAccessGuard)
  rename(
    @Param('familyId') familyId: string,
    @Body(new ZodPipe(familySchema)) body: FamilyBody,
  ): Promise<FamilySummary> {
    return this.families.rename(familyId, body.name);
  }

  @Delete(':familyId')
  @UseGuards(FamilyAccessGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('familyId') familyId: string): Promise<void> {
    return this.families.delete(familyId);
  }
}
