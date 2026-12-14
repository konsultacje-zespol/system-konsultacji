import { OutboxStatus } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError, ErrorCode } from '../errors.js';

const LAST_NOTIFICATIONS = 50;

// The fields of a notification the admin panel shows
const outboxFields = {
  id: true,
  type: true,
  recipient: true,
  status: true,
  attempts: true,
  lastError: true,
  createdAt: true,
  sentAt: true,
};

export async function listLastNotifications() {
  return prisma.outboxEvent.findMany({
    select: outboxFields,
    orderBy: { createdAt: 'desc' },
    take: LAST_NOTIFICATIONS,
  });
}

// Only a FAILED notification can be retried: it goes back to PENDING with 0 attempts,
// and the outbox worker sends it again within 10 seconds.
export async function retryNotification(id) {
  const result = await prisma.outboxEvent.updateMany({
    where: { id, status: OutboxStatus.FAILED },
    data: { status: OutboxStatus.PENDING, attempts: 0, lastError: null },
  });

  if (result.count === 0) {
    throw new AppError(ErrorCode.NOT_FOUND, 'No failed notification with this id');
  }

  return prisma.outboxEvent.findUnique({ where: { id }, select: outboxFields });
}
