import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { homePathFor, NAV_ITEMS } from './navigation.ts';

describe('homePathFor (target of the 404 page link)', () => {
  it('sends a workshop user to the catalogue', () => {
    assert.equal(homePathFor('WORKSHOP'), '/catalog');
  });

  it('sends supplier staff and admins to the dashboard', () => {
    assert.equal(homePathFor('SUPPLIER_STAFF'), '/supplier/dashboard');
    assert.equal(homePathFor('SUPPLIER_ADMIN'), '/supplier/dashboard');
  });
});

describe('NAV_ITEMS badges', () => {
  it('puts the unread badge only on the Notifications entry', () => {
    const withBadge = NAV_ITEMS.filter((item) => item.badge !== undefined);
    assert.deepEqual(
      withBadge.map((item) => [item.path, item.badge]),
      [['/notifications', 'unreadNotifications']],
    );
  });

  it('shows the Notifications entry, and so its badge, only to workshop users', () => {
    const notifications = NAV_ITEMS.find((item) => item.path === '/notifications');
    assert.deepEqual(notifications?.roles, ['WORKSHOP']);
  });
});
