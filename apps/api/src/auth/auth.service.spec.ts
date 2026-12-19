import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import { PasswordHasher } from './password/password-hasher';
import { UserRepository } from './repositories/user.repository';
import { AuthService } from './auth.service';

/** In-memory fake: no database needed for unit tests. */
class FakeUserRepository implements UserRepository {
  constructor(private readonly users: User[]) {}
  async findByEmail(email: string) {
    return this.users.find((u) => u.email === email) ?? null;
  }
  async findById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }
}

/** "Hashes" by adding a prefix, so tests stay fast and readable. */
class FakePasswordHasher implements PasswordHasher {
  async hash(plain: string) {
    return `hashed:${plain}`;
  }
  async verify(plain: string, hash: string) {
    return hash === `hashed:${plain}`;
  }
}

const workshopUser: User = {
  id: 'user-1',
  email: 'usta@example.com',
  passwordHash: 'hashed:secret',
  name: 'Usta',
  role: Role.WORKSHOP,
  workshopId: 'workshop-1',
  createdAt: new Date(),
};

describe('AuthService', () => {
  let service: AuthService;
  const jwt = new JwtService({ secret: 'test-secret' });

  beforeEach(() => {
    service = new AuthService(
      new FakeUserRepository([workshopUser]),
      new FakePasswordHasher(),
      jwt,
    );
  });

  it('logs in with correct credentials and returns a token with the role and workshop', async () => {
    const { token, user } = await service.login('usta@example.com', 'secret');
    expect(user).toEqual({
      id: 'user-1',
      email: 'usta@example.com',
      name: 'Usta',
      role: Role.WORKSHOP,
      workshopId: 'workshop-1',
    });
    const payload = await jwt.verifyAsync(token);
    expect(payload.sub).toBe('user-1');
    expect(payload.role).toBe(Role.WORKSHOP);
    expect(payload.workshopId).toBe('workshop-1');
  });

  it('treats the email case-insensitively', async () => {
    await expect(service.login('USTA@example.com', 'secret')).resolves.toBeDefined();
  });

  it('rejects a wrong password', async () => {
    await expect(service.login('usta@example.com', 'wrong')).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an unknown email with the same error as a wrong password', async () => {
    await expect(service.login('nobody@example.com', 'secret')).rejects.toThrow(
      'Invalid email or password.',
    );
  });

  it('still verifies a password for an unknown email, so timing does not reveal which emails exist', async () => {
    const hasher = new FakePasswordHasher();
    const verify = jest.spyOn(hasher, 'verify');
    const timedService = new AuthService(new FakeUserRepository([workshopUser]), hasher, jwt);

    await expect(timedService.login('nobody@example.com', 'secret')).rejects.toThrow(
      'Invalid email or password.',
    );
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('returns the current user, or 401 if the user no longer exists', async () => {
    await expect(service.me('user-1')).resolves.toMatchObject({ id: 'user-1' });
    await expect(service.me('deleted')).rejects.toThrow(UnauthorizedException);
  });
});
