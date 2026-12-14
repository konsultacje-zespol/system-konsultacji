import express from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError, ErrorCode } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { seedDemo } from '../seed/seed-demo.js';
import { listLastNotifications, retryNotification } from './admin.service.js';

// mounted in src/app.js under /admin with requireRole(Role.ADMIN)
export const adminRouter = express.Router();

const idParamsSchema = z.object({
  id: z.string().uuid(),
});

/**
 * @openapi
 * /admin/demo/reset:
 *   post:
 *     tags: [Admin]
 *     summary: Deletes all data and loads the demo data again
 *     description: >
 *       Works only when DEMO_RESET_ENABLED=true. The demo accounts keep their ids,
 *       so the admin stays logged in after the reset.
 *     responses:
 *       201:
 *         description: Demo data loaded
 *         content:
 *           application/json:
 *             example:
 *               durationMs: 1840
 *               counts: { users: 25, admins: 1, lecturers: 4, students: 20, officeHours: 9, slots: 210, bookings: 30, outboxEvents: 5 }
 *       401:
 *         description: Not logged in (UNAUTHENTICATED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: Not an admin, or demo reset is disabled (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 403, code: FORBIDDEN, message: Demo reset is disabled }
 */
adminRouter.post('/demo/reset', async (req, res) => {
  if (!config.DEMO_RESET_ENABLED) {
    throw new AppError(ErrorCode.FORBIDDEN, 'Demo reset is disabled');
  }

  // Two resets at the same moment are not handled: the button in the UI is disabled while one runs
  const result = await seedDemo(new Date());
  res.status(201).json(result);
});

/**
 * @openapi
 * /admin/outbox:
 *   get:
 *     tags: [Admin]
 *     summary: The last 50 e-mail notifications, newest first
 *     responses:
 *       200:
 *         description: Notifications
 *         content:
 *           application/json:
 *             example:
 *               - id: f0000000-0000-4000-8000-000000000001
 *                 type: BOOKING_CONFIRMED
 *                 recipient: student@demo.konsultacje.local
 *                 status: FAILED
 *                 attempts: 3
 *                 lastError: connect ECONNREFUSED 127.0.0.1:1025
 *                 createdAt: '2026-12-14T09:00:00.000Z'
 *                 sentAt: null
 *       401:
 *         description: Not logged in (UNAUTHENTICATED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: Not an admin (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
adminRouter.get('/outbox', async (req, res) => {
  const notifications = await listLastNotifications();
  res.json(notifications);
});

/**
 * @openapi
 * /admin/outbox/{id}/retry:
 *   post:
 *     tags: [Admin]
 *     summary: Sends a FAILED notification again (back to PENDING with 0 attempts)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: The notification, now PENDING
 *         content:
 *           application/json:
 *             example:
 *               id: f0000000-0000-4000-8000-000000000001
 *               type: BOOKING_CONFIRMED
 *               recipient: student@demo.konsultacje.local
 *               status: PENDING
 *               attempts: 0
 *               lastError: null
 *               createdAt: '2026-12-14T09:00:00.000Z'
 *               sentAt: null
 *       400:
 *         description: The id is not a UUID (VALIDATION_FAILED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Not logged in (UNAUTHENTICATED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: Not an admin (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: No FAILED notification with this id (NOT_FOUND)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 404, code: NOT_FOUND, message: No failed notification with this id }
 */
adminRouter.post('/outbox/:id/retry', validate(idParamsSchema, 'params'), async (req, res) => {
  const notification = await retryNotification(req.validated.params.id);
  res.json(notification);
});
