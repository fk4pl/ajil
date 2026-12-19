import { DomainError } from '../../shared/domain/domain-error';

/** 409: logins are identified by email, so an email can belong to one user only. */
export const emailTaken = (): DomainError =>
  new DomainError('EMAIL_TAKEN', 'A user with this email already exists.', 409);

/** 409: a workshop is identified by its tax number. */
export const taxNumberTaken = (): DomainError =>
  new DomainError('TAX_NUMBER_TAKEN', 'A workshop with this tax number already exists.', 409);
