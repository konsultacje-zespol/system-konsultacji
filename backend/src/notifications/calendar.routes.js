import { BookingStatus } from '@prisma/client';
import express from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { AppError, ErrorCode } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { loadBookingEmailData } from './booking-email-data.js';
import { buildInvitation } from './invitation.js';

// mounted in src/app.js under /bookings with requireRole(Role.STUDENT), next to the bookings router
export const calendarRouter = express.Router();

const calendarParamsSchema = z.object({
  id: z.string().uuid(),
});

/**
 * @openapi
 * /bookings/{id}/calendar.ics:
 *   get:
 *     tags: [Bookings]
 *     summary: Downloads the booking as a calendar file (.ics) for any calendar app
 *     description: Only for the student's own CONFIRMED booking; otherwise 404.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: The calendar file (konsultacje.ics)
 *         content:
 *           text/calendar:
 *             schema: { type: string }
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
 *         description: Not a student (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: No such booking, it belongs to another student, or it is cancelled (NOT_FOUND)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
calendarRouter.get('/:id/calendar.ics', validate(calendarParamsSchema, 'params'), async (req, res) => {
  // Only the student's own, still active booking. Someone else's booking also gives 404,
  // so nobody can find out that it exists.
  const booking = await prisma.booking.findFirst({
    where: {
      id: req.validated.params.id,
      studentId: req.user.id,
      status: BookingStatus.CONFIRMED,
    },
    select: { id: true },
  });
  if (!booking) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Booking not found');
  }

  const data = await loadBookingEmailData(booking.id);

  res.type('text/calendar; charset=utf-8');
  res.attachment('konsultacje.ics');
  res.send(buildInvitation(data, 'PUBLISH'));
});
