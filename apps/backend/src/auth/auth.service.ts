import { Injectable } from '@nestjs/common';
import { SteamProfiles } from '../steam/application/steam-profiles.ts';
import { UsersRepository } from '../users/users.repository.ts';
import { SessionsRepository } from './sessions.repository.ts';

@Injectable()
export class AuthService {
  constructor(
    private readonly profiles: SteamProfiles,
    private readonly users: UsersRepository,
    private readonly sessions: SessionsRepository,
  ) {}

  /** `steamId64` must come from a verified OpenID response. */
  async logIn(steamId64: string): Promise<{ token: string; expiresAt: Date }> {
    const lookup = await this.profiles.lookUp(steamId64);
    const profile = lookup.kind === 'found' ? lookup.profile : null;
    const user = await this.users.findOrCreateForSteamId(steamId64, profile);
    return this.sessions.create(user.id);
  }
}
