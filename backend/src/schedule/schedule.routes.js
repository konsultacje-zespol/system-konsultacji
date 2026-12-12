import express from 'express';
import { validate } from '../middleware/validate.js';
import { scheduleQuerySchema } from './schedule.schemas.js';
import { getSchedule } from './schedule.service.js';

// mounted in src/app.js under /lecturer with requireRole(Role.LECTURER).
// the lecturer is always the logged-in user (req.user.id), never a value from the request.
// the cancellation endpoints will be added to this router in sprint 3.
export const scheduleRouter = express.Router();

/**
 * @openapi
 * /lecturer/schedule:
 *   get:
 *     tags: [Schedule]
 *     summary: The logged-in lecturer's slots in one week (Monday 00:00 to Monday 00:00 Polish time) with booked students
 *     description: >
 *       Returns OPEN and CANCELLED slots ordered by start time. bookings lists only CONFIRMED bookings
 *       (who is coming and with what topic). location is the full location, also the Teams link.
 *     parameters:
 *       - in: query
 *         name: weekStart
 *         required: true
 *         description: Monday of the week, YYYY-MM-DD
 *         schema: { type: string, example: '2026-11-23' }
 *     responses:
 *       200:
 *         description: List of ScheduleSlot
 *         content:
 *           application/json:
 *             example:
 *               - id: d0000000-0000-4000-8000-000000000001
 *                 startsAt: '2026-11-25T13:00:00.000Z'
 *                 endsAt: '2026-11-25T13:15:00.000Z'
 *                 capacity: 3
 *                 bookedCount: 2
 *                 mode: IN_PERSON
 *                 location: 'Sala 204, bud. B-1'
 *                 status: OPEN
 *                 cancelReason: null
 *                 bookings:
 *                   - id: e0000000-0000-4000-8000-000000000001
 *                     topic: Zadanie 3 z listy 5
 *                     student: { firstName: Anna, lastName: Nowak, email: anna.nowak@demo.konsultacje.local }
 *                   - id: e0000000-0000-4000-8000-000000000002
 *                     topic: Pytanie o projekt zaliczeniowy
 *                     student: { firstName: Piotr, lastName: Wiśniewski, email: piotr.wisniewski@demo.konsultacje.local }
 *               - id: d0000000-0000-4000-8000-000000000002
 *                 startsAt: '2026-11-26T09:00:00.000Z'
 *                 endsAt: '2026-11-26T09:15:00.000Z'
 *                 capacity: 1
 *                 bookedCount: 0
 *                 mode: ONLINE
 *                 location: 'https://teams.microsoft.com/l/meetup-join/abc'
 *                 status: CANCELLED
 *                 cancelReason: Choroba prowadzącego
 *                 bookings: []
 *       400:
 *         description: weekStart is missing, has a wrong format or is not a Monday (VALIDATION_FAILED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 400, code: VALIDATION_FAILED, message: weekStart must be a Monday in the format YYYY-MM-DD }
 *       401:
 *         description: Not logged in (UNAUTHENTICATED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 401, code: UNAUTHENTICATED, message: Not logged in }
 *       403:
 *         description: Not a lecturer (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 403, code: FORBIDDEN, message: You do not have access to this resource }
 */
scheduleRouter.get('/schedule', validate(scheduleQuerySchema, 'query'), async (req, res) => {
  const slots = await getSchedule(req.user.id, req.validated.query.weekStart);
  res.json(slots);
});
