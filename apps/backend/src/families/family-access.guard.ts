import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.guard.ts';
import { NotFoundError } from '../shared/errors.ts';
import { uuidPipe } from '../shared/validation.ts';
import { FamiliesRepository } from './families.repository.ts';

/** Every controller under `/families/:familyId` must use this guard. */
@Injectable()
export class FamilyAccessGuard implements CanActivate {
  constructor(private readonly families: FamiliesRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const familyId = uuidPipe.transform(request.params.familyId);
    if (await this.families.isMember(familyId, request.user.steamAccountId)) return true;
    // The same answer as for a family that does not exist, so IDs cannot be probed.
    throw new NotFoundError('FAMILY_NOT_FOUND', 'Family not found');
  }
}
