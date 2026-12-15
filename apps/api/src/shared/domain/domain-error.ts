/**
 * Base class for business rule violations raised by the domain layer.
 * The domain does not know about HTTP; the exception filter maps
 * `statusCode` to the response (422 Unprocessable Entity by default).
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 422,
  ) {
    super(message);
    this.name = new.target.name;
  }
}
