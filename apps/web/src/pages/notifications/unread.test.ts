import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { badgeText, countUnread } from './unread.ts';

const unread = { readAt: null };
const read = { readAt: '2026-12-20T10:00:00.000Z' };

describe('countUnread', () => {
  it('returns 0 for an empty list', () => {
    assert.equal(countUnread([]), 0);
  });

  it('returns 0 when every notification is read', () => {
    assert.equal(countUnread([read, read]), 0);
  });

  it('counts only the notifications without a read date', () => {
    assert.equal(countUnread([unread, read, unread, read, unread]), 3);
  });
});

describe('badgeText', () => {
  it('is empty for zero so the badge is hidden', () => {
    assert.equal(badgeText(0), '');
  });

  it('shows the exact number from 1 to 99', () => {
    assert.equal(badgeText(1), '1');
    assert.equal(badgeText(99), '99');
  });

  it('shows "99+" above 99 so the badge stays small', () => {
    assert.equal(badgeText(100), '99+');
    assert.equal(badgeText(1234), '99+');
  });
});
