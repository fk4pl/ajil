import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { api, ApiError } from './client.ts';

const realFetch = globalThis.fetch;
let lastCall: { url: string; init: RequestInit } | null = null;

/** Replaces fetch with one that records the call and answers with `response`. */
function answerWith(response: Response): void {
  globalThis.fetch = async (url, init) => {
    lastCall = { url: String(url), init: init ?? {} };
    return response;
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('api client', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
    lastCall = null;
  });

  it('sends the auth cookie and a JSON body to the /api prefix', async () => {
    answerWith(json(201, { id: 'o1' }));
    const result = await api.post<{ id: string }>('/orders', { lines: [] });
    assert.deepEqual(result, { id: 'o1' });
    assert.equal(lastCall?.url, '/api/orders');
    assert.equal(lastCall?.init.credentials, 'include');
    assert.equal(lastCall?.init.body, '{"lines":[]}');
  });

  it("turns the backend's { error: { code, message } } into an ApiError", async () => {
    answerWith(json(422, { error: { code: 'CREDIT_LIMIT', message: 'Not enough credit.' } }));
    await assert.rejects(api.post('/orders/1/approve'), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 422);
      assert.equal(error.code, 'CREDIT_LIMIT');
      assert.equal(error.message, 'Not enough credit.');
      return true;
    });
  });

  it('uses a generic message when the error response is not JSON', async () => {
    answerWith(new Response('Bad gateway', { status: 502 }));
    await assert.rejects(api.get('/orders'), {
      name: 'Error',
      status: 502,
      code: 'ERROR',
      message: 'Something went wrong.',
    });
  });

  it('returns nothing for 204 No Content', async () => {
    answerWith(new Response(null, { status: 204 }));
    assert.equal(await api.post('/auth/logout'), undefined);
  });
});
