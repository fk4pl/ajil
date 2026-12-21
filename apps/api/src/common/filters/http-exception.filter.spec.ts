import { ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { DomainError } from '../../shared/domain/domain-error';
import { HttpExceptionFilter, TOO_MANY_REQUESTS_MESSAGE } from './http-exception.filter';

/** A fake Express response that remembers the status and body it was given. */
function fakeHost() {
  const sent: { status?: number; body?: unknown } = {};
  const response = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: unknown) {
      sent.body = body;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  return { host, sent };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  beforeAll(() => {
    // The filter logs unknown errors; keep the test output clean.
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('returns a domain error with its own code, message and status', () => {
    const { host, sent } = fakeHost();
    filter.catch(new DomainError('CREDIT_LIMIT', 'Not enough credit.', 422), host);
    expect(sent).toEqual({
      status: 422,
      body: { error: { code: 'CREDIT_LIMIT', message: 'Not enough credit.' } },
    });
  });

  it('joins the validation messages of a 400 into one string', () => {
    const { host, sent } = fakeHost();
    filter.catch(new BadRequestException(['amount must be positive', 'method is required']), host);
    expect(sent).toEqual({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'amount must be positive; method is required',
        },
      },
    });
  });

  it('maps an HTTP exception to a readable code', () => {
    const { host, sent } = fakeHost();
    filter.catch(new NotFoundException('Order not found.'), host);
    expect(sent.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Order not found.' } });
  });

  it('answers a rate-limit error with a plain message, without the internal class name', () => {
    const { host, sent } = fakeHost();
    filter.catch(new ThrottlerException(), host);
    expect(sent).toEqual({
      status: 429,
      body: { error: { code: 'TOO_MANY_REQUESTS', message: TOO_MANY_REQUESTS_MESSAGE } },
    });
    expect(JSON.stringify(sent.body)).not.toMatch(/Throttler/);
  });

  it('hides the details of an unexpected error behind a generic 500', () => {
    const { host, sent } = fakeHost();
    filter.catch(new Error('connect ECONNREFUSED 127.0.0.1:5432 password=secret'), host);
    expect(sent.status).toBe(500);
    expect(sent.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
    });
    expect(JSON.stringify(sent.body)).not.toMatch(/ECONNREFUSED|secret/);
  });
});
