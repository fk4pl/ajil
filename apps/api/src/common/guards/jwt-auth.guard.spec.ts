import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { AUTH_COOKIE, AuthUser } from '../auth/auth-user';
import { JwtAuthGuard } from './jwt-auth.guard';

const jwt = new JwtService({ secret: 'unit-test-secret' });

function contextWith(cookies: Record<string, string> | undefined) {
  const request: { cookies?: Record<string, string>; user?: AuthUser } = { cookies };
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

function guard(isPublic = false): JwtAuthGuard {
  const reflector = { getAllAndOverride: () => isPublic } as unknown as Reflector;
  return new JwtAuthGuard(jwt, reflector);
}

describe('JwtAuthGuard', () => {
  it('lets a @Public() endpoint through without a cookie', async () => {
    await expect(guard(true).canActivate(contextWith(undefined).context)).resolves.toBe(true);
  });

  it('rejects a request without the auth cookie with 401', async () => {
    await expect(guard().canActivate(contextWith({}).context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a token signed with another secret with 401', async () => {
    const forged = await new JwtService({ secret: 'attacker' }).signAsync({ sub: 'u1' });
    await expect(
      guard().canActivate(contextWith({ [AUTH_COOKIE]: forged }).context),
    ).rejects.toThrow('Your session is invalid or has expired.');
  });

  it('rejects an expired token with 401', async () => {
    const expired = await jwt.signAsync({ sub: 'u1' }, { expiresIn: -10 });
    await expect(
      guard().canActivate(contextWith({ [AUTH_COOKIE]: expired }).context),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('attaches the user from a valid token, including the workshop', async () => {
    const token = await jwt.signAsync({
      sub: 'u1',
      email: 'demir@ajil.local',
      name: 'Ayse Demir',
      role: Role.WORKSHOP,
      workshopId: 'w1',
    });
    const { context, request } = contextWith({ [AUTH_COOKIE]: token });
    await expect(guard().canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'u1',
      email: 'demir@ajil.local',
      name: 'Ayse Demir',
      role: Role.WORKSHOP,
      workshopId: 'w1',
    });
  });
});
