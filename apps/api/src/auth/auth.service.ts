import { randomUUID } from 'node:crypto';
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

  /** A hash no password matches, made once with the real hasher so it costs the same to verify. */
  private dummyHashPromise: Promise<string> | null = null;

  private dummyHash(): Promise<string> {
    this.dummyHashPromise ??= this.hasher.hash(randomUUID());
    return this.dummyHashPromise;
  }

  /**
   * Checks the credentials and returns a signed JWT plus the user.
   * The same error is used for "unknown email" and "wrong password" so an
   * attacker cannot find out which emails exist. For an unknown email the
   * password is still checked against a dummy hash, so the response takes as
   * long as for a known one and the timing does not give the answer away either.
   */
  async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const user = await this.users.findByEmail(email.toLowerCase());
    const hash = user?.passwordHash ?? (await this.dummyHash());
    const valid = await this.hasher.verify(password, hash);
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
