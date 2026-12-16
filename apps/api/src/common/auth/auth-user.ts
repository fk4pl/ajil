import type { Role } from '@prisma/client';

/** The logged-in user, taken from the JWT and attached to the request. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** Only set for WORKSHOP users. */
  workshopId: string | null;
}

/** Claims stored inside the JWT. */
export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  workshopId: string | null;
}

export const AUTH_COOKIE = 'ajil_token';
