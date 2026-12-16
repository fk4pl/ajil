import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import { AuthUser, JwtPayload } from '../common/auth/auth-user';
import { PASSWORD_HASHER } from './password/password-hasher';
import type { PasswordHasher } from './password/password-hasher';
import { USER_REPOSITORY } from './repositories/user.repository';
import type { UserRepository } from './repositories/user.repository';

@Injectable()
export class AuthService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Checks the credentials and returns a signed JWT plus the user.
   * The same error is used for "unknown email" and "wrong password" so an
   * attacker cannot find out which emails exist.
   */
  async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const user = await this.users.findByEmail(email.toLowerCase());
    const valid = user !== null && (await this.hasher.verify(password, user.passwordHash));
    if (!user || !valid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const authUser = toAuthUser(user);
    const payload: JwtPayload = {
      sub: authUser.id,
      email: authUser.email,
      name: authUser.name,
      role: authUser.role,
      workshopId: authUser.workshopId,
    };
    return { token: await this.jwt.signAsync(payload), user: authUser };
  }

  /** Reads the user again from the database so deleted users cannot keep using old tokens. */
  async me(userId: string): Promise<AuthUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException('Please log in.');
    return toAuthUser(user);
  }
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    workshopId: user.workshopId,
  };
}
