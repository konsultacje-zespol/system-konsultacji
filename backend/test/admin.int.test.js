import { OutboxStatus, OutboxType, Role } from '@prisma/client';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { prisma } from '../src/db.js';
import { DEMO_ADMIN } from '../src/seed/demo-accounts.js';
import { seedDemo } from '../src/seed/seed-demo.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createBooking, createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

// One notification row (with the booking it belongs to) in the given status
async function createNotification(status) {
  const lecturer = await createUser({ role: Role.LECTURER });
  const student = await createUser({ role: Role.STUDENT });
  const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id });
  const booking = await createBooking({ slotId: slot.id, studentId: student.id });

  return prisma.outboxEvent.create({
    data: {
      type: OutboxType.BOOKING_CONFIRMED,
      bookingId: booking.id,
      recipient: student.email,
      status,
      attempts: status === OutboxStatus.FAILED ? 3 : 1,
      lastError: status === OutboxStatus.FAILED ? 'SMTP is down' : null,
    },
  });
}

async function loggedInAdmin() {
  const admin = await createUser({ role: Role.ADMIN });
  const agent = createTestAgent();
  await loginAs(agent, admin.id);
  return agent;
}

describe('admin API', () => {
  beforeEach(async () => {
    await cleanDatabase();
  });

  afterEach(() => {
    config.DEMO_RESET_ENABLED = true;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /admin/demo/reset', () => {
    it('loads the demo data (201 with counts) and the admin stays logged in', async () => {
      await seedDemo(new Date());
      const agent = createTestAgent();
      await loginAs(agent, DEMO_ADMIN.id);

      const response = await agent.post('/api/v1/admin/demo/reset');

      expect(response.status).toBe(201);
      expect(response.body.counts.students).toBe(20);
      expect(typeof response.body.durationMs).toBe('number');

      const meResponse = await agent.get('/api/v1/auth/me');
      expect(meResponse.status).toBe(200);
      expect(meResponse.body.id).toBe(DEMO_ADMIN.id);
    });

    it('with DEMO_RESET_ENABLED = false returns 403', async () => {
      const agent = await loggedInAdmin();
      config.DEMO_RESET_ENABLED = false;

      const response = await agent.post('/api/v1/admin/demo/reset');

      expect(response.status).toBe(403);
      expect(response.body.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /admin/outbox', () => {
    it('returns the notifications for the admin', async () => {
      const notification = await createNotification(OutboxStatus.SENT);
      const agent = await loggedInAdmin();

      const response = await agent.get('/api/v1/admin/outbox');

      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(1);
      expect(response.body[0].id).toBe(notification.id);
    });

    it('a student gets 403', async () => {
      const student = await createUser({ role: Role.STUDENT });
      const agent = createTestAgent();
      await loginAs(agent, student.id);

      const response = await agent.get('/api/v1/admin/outbox');

      expect(response.status).toBe(403);
      expect(response.body.code).toBe('FORBIDDEN');
    });
  });

  describe('POST /admin/outbox/:id/retry', () => {
    it('a FAILED notification goes back to PENDING with 0 attempts', async () => {
      const notification = await createNotification(OutboxStatus.FAILED);
      const agent = await loggedInAdmin();

      const response = await agent.post(`/api/v1/admin/outbox/${notification.id}/retry`);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe(OutboxStatus.PENDING);
      expect(response.body.attempts).toBe(0);
      expect(response.body.lastError).toBeNull();
    });

    it('a SENT notification returns 404', async () => {
      const notification = await createNotification(OutboxStatus.SENT);
      const agent = await loggedInAdmin();

      const response = await agent.post(`/api/v1/admin/outbox/${notification.id}/retry`);

      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    });
  });
});
