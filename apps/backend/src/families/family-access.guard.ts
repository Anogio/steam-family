import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.guard.ts';
import { AppError } from '../shared/errors.ts';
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
    throw new AppError(HttpStatus.NOT_FOUND, 'FAMILY_NOT_FOUND', 'Family not found');
  }
}
