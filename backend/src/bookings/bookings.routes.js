import express from 'express';
import { validate } from '../middleware/validate.js';
import { createBookingSchema, mineQuerySchema } from './bookings.schemas.js';
import { createBooking, listMyBookings } from './bookings.service.js';

// mounted in src/app.js under /bookings with requireRole(Role.STUDENT).
// the student is always the logged-in user (req.user.id), never a value from the request.
export const bookingsRouter = express.Router();

/**
 * @openapi
 * /bookings:
 *   post:
 *     tags: [Bookings]
 *     summary: Books one place in a slot for the logged-in student
 *     description: >
 *       Booking closes 15 minutes before the start. A student may have at most 3 upcoming bookings.
 *       The confirmation e-mail is sent shortly after by the outbox worker.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example:
 *             slotId: d0000000-0000-4000-8000-000000000001
 *             topic: Zadanie 3 z listy 5
 *     responses:
 *       201:
 *         description: Booked (BookingDto)
 *         content:
 *           application/json:
 *             example:
 *               id: e0000000-0000-4000-8000-000000000001
 *               status: CONFIRMED
 *               topic: Zadanie 3 z listy 5
 *               cancelReason: null
 *               canCancel: true
 *               cancellableUntil: '2026-11-25T12:00:00.000Z'
 *               slot: { id: d0000000-0000-4000-8000-000000000001, startsAt: '2026-11-25T13:00:00.000Z', endsAt: '2026-11-25T13:15:00.000Z', mode: IN_PERSON, location: 'Sala 204, bud. B-1' }
 *               lecturer: { id: a0000000-0000-4000-8000-000000000002, title: dr, firstName: Jan, lastName: Kowalski }
 *       400:
 *         description: Invalid data, e.g. a topic shorter than 3 characters (VALIDATION_FAILED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 400, code: VALIDATION_FAILED, message: Invalid data, errors: [{ field: topic, message: 'String must contain at least 3 character(s)' }] }
 *       401:
 *         description: Not logged in (UNAUTHENTICATED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 401, code: UNAUTHENTICATED, message: Not logged in }
 *       403:
 *         description: Not a student (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 403, code: FORBIDDEN, message: You do not have access to this resource }
 *       404:
 *         description: No such slot (NOT_FOUND)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 404, code: NOT_FOUND, message: Slot not found }
 *       409:
 *         description: >
 *           The slot is full (SLOT_FULL), cancelled or closed for booking (SLOT_UNAVAILABLE),
 *           or the student has already booked it (ALREADY_BOOKED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             examples:
 *               SLOT_FULL:
 *                 value: { statusCode: 409, code: SLOT_FULL, message: This slot is full }
 *               SLOT_UNAVAILABLE:
 *                 value: { statusCode: 409, code: SLOT_UNAVAILABLE, message: This slot can no longer be booked }
 *               ALREADY_BOOKED:
 *                 value: { statusCode: 409, code: ALREADY_BOOKED, message: You have already booked this slot }
 *       422:
 *         description: The student already has 3 upcoming bookings (MAX_ACTIVE_BOOKINGS_REACHED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 422, code: MAX_ACTIVE_BOOKINGS_REACHED, message: You already have 3 upcoming bookings }
 */
bookingsRouter.post('/', validate(createBookingSchema), async (req, res) => {
  const booking = await createBooking(req.user.id, req.validated.body);
  res.status(201).json(booking);
});

/**
 * @openapi
 * /bookings/mine:
 *   get:
 *     tags: [Bookings]
 *     summary: The logged-in student's bookings (at most 50)
 *     description: >
 *       upcoming = confirmed, not started yet, soonest first; past = confirmed, already started, newest first;
 *       cancelled = cancelled by the student or the lecturer, last cancelled first.
 *     parameters:
 *       - in: query
 *         name: scope
 *         required: false
 *         schema: { type: string, enum: [upcoming, past, cancelled], default: upcoming }
 *     responses:
 *       200:
 *         description: List of BookingDto
 *         content:
 *           application/json:
 *             example:
 *               - id: e0000000-0000-4000-8000-000000000001
 *                 status: CONFIRMED
 *                 topic: Zadanie 3 z listy 5
 *                 cancelReason: null
 *                 canCancel: true
 *                 cancellableUntil: '2026-11-25T12:00:00.000Z'
 *                 slot: { id: d0000000-0000-4000-8000-000000000001, startsAt: '2026-11-25T13:00:00.000Z', endsAt: '2026-11-25T13:15:00.000Z', mode: ONLINE, location: 'https://teams.microsoft.com/l/meetup-join/abc' }
 *                 lecturer: { id: a0000000-0000-4000-8000-000000000002, title: dr, firstName: Jan, lastName: Kowalski }
 *       400:
 *         description: Unknown scope (VALIDATION_FAILED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 400, code: VALIDATION_FAILED, message: Invalid data, errors: [{ field: scope, message: "Invalid enum value. Expected 'upcoming' | 'past' | 'cancelled', received 'old'" }] }
 *       401:
 *         description: Not logged in (UNAUTHENTICATED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 401, code: UNAUTHENTICATED, message: Not logged in }
 *       403:
 *         description: Not a student (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 403, code: FORBIDDEN, message: You do not have access to this resource }
 */
bookingsRouter.get('/mine', validate(mineQuerySchema, 'query'), async (req, res) => {
  const bookings = await listMyBookings(req.user.id, req.validated.query.scope);
  res.json(bookings);
});
