import { NotFoundException } from '@nestjs/common';
import { NotificationType, Role, type Notification } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { NotificationService } from './notification.service';
import type { NotificationRepository } from './repositories/notification.repository';

const user: AuthUser = {
  id: 'u1',
  email: 'u1@example.com',
  name: 'User',
  role: Role.WORKSHOP,
  workshopId: 'w1',
};

const row = (id: string, userId: string): Notification => ({
  id,
  userId,
  type: NotificationType.INVOICE_DUE_SOON,
  message: `Message ${id}`,
  relatedInvoiceId: null,
  dedupKey: null,
  readAt: null,
  createdAt: new Date('2026-12-18T07:00:00Z'),
});

/** In-memory notifications of two users. */
class FakeNotifications {
  rows = [row('n1', 'u1'), row('n2', 'u2')];

  async findByUser(userId: string) {
    return this.rows.filter((n) => n.userId === userId);
  }
  async markRead(id: string, userId: string) {
    const found = this.rows.find((n) => n.id === id && n.userId === userId);
    if (found && !found.readAt) found.readAt = new Date();
    return found !== undefined;
  }
}

describe('NotificationService', () => {
  let repo: FakeNotifications;
  let service: NotificationService;

  beforeEach(() => {
    repo = new FakeNotifications();
    service = new NotificationService(repo as unknown as NotificationRepository);
  });

  it("lists only the logged-in user's notifications", async () => {
    const list = await service.list(user);
    expect(list.map((n) => n.id)).toEqual(['n1']);
    expect(list[0]).not.toHaveProperty('dedupKey');
  });

  it('marks the own notification as read', async () => {
    await service.markRead(user, 'n1');
    expect(repo.rows[0].readAt).toBeInstanceOf(Date);
  });

  it("returns 404 for another user's notification and leaves it unread", async () => {
    await expect(service.markRead(user, 'n2')).rejects.toThrow(NotFoundException);
    expect(repo.rows[1].readAt).toBeNull();
  });
});
