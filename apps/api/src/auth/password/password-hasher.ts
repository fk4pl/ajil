/** Injection token for {@link PasswordHasher}. */
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');

/** Hashing is behind an interface so tests can use a fast fake. */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}
