import express from 'express';
import { validate } from '../middleware/validate.js';
import { lecturerParamsSchema, searchQuerySchema, slotsQuerySchema } from './lecturers.schemas.js';
import { getLecturer, listLecturerSlots, searchLecturers } from './lecturers.service.js';

// mounted in src/app.js under /lecturers with requireRole(Role.STUDENT).
export const lecturersRouter = express.Router();

/**
 * @openapi
 * /lecturers:
 *   get:
 *     tags: [Lecturers]
 *     summary: Lecturers found by last or first name (at most 50, alphabetically)
 *     description: >
 *       Without search returns all lecturers. The search ignores letter case and Polish characters,
 *       so "lukasiewicz" and "ŁUKA" both find "Łukasiewicz".
 *     parameters:
 *       - in: query
 *         name: search
 *         required: false
 *         schema: { type: string, maxLength: 100 }
 *         example: lukasiewicz
 *     responses:
 *       200:
 *         description: List of lecturers
 *         content:
 *           application/json:
 *             example:
 *               - id: a0000000-0000-4000-8000-000000000003
 *                 title: prof. dr hab.
 *                 firstName: Anna
 *                 lastName: Łukasiewicz
 *                 department: Instytut Informatyki
 *       400:
 *         description: search longer than 100 characters (VALIDATION_FAILED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 400, code: VALIDATION_FAILED, message: Invalid data, errors: [{ field: search, message: 'String must contain at most 100 character(s)' }] }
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
lecturersRouter.get('/', validate(searchQuerySchema, 'query'), async (req, res) => {
  const lecturers = await searchLecturers(req.validated.query.search);
  res.json(lecturers);
});

/**
 * @openapi
 * /lecturers/{id}:
 *   get:
 *     tags: [Lecturers]
 *     summary: One lecturer (header of the lecturer page)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: The lecturer
 *         content:
 *           application/json:
 *             example:
 *               id: a0000000-0000-4000-8000-000000000003
 *               title: prof. dr hab.
 *               firstName: Anna
 *               lastName: Łukasiewicz
 *               department: Instytut Informatyki
 *       400:
 *         description: The id is not a UUID (VALIDATION_FAILED)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 400, code: VALIDATION_FAILED, message: Invalid data, errors: [{ field: id, message: Invalid uuid }] }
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
 *         description: No such lecturer, or the id belongs to a student or an admin (NOT_FOUND)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 404, code: NOT_FOUND, message: Lecturer not found }
 */
lecturersRouter.get('/:id', validate(lecturerParamsSchema, 'params'), async (req, res) => {
  const lecturer = await getLecturer(req.validated.params.id);
  res.json(lecturer);
});

/**
 * @openapi
 * /lecturers/{id}/slots:
 *   get:
 *     tags: [Lecturers]
 *     summary: The lecturer's slots in one week (Monday 00:00 to Monday 00:00 Polish time), open and cancelled
 *     description: >
 *       locationLabel is the room or "Microsoft Teams" — the Teams link is never returned here.
 *       unavailableReason is CANCELLED, FULL or CLOSED (booking closes 15 minutes before the start), otherwise null.
 *       myBookingId is the id of the logged-in student's confirmed booking in this slot, otherwise null.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: weekStart
 *         required: true
 *         description: Monday of the week, YYYY-MM-DD
 *         schema: { type: string, example: '2026-11-23' }
 *     responses:
 *       200:
 *         description: List of StudentSlot, ordered by start time
 *         content:
 *           application/json:
 *             example:
 *               - id: d0000000-0000-4000-8000-000000000001
 *                 startsAt: '2026-11-25T13:00:00.000Z'
 *                 endsAt: '2026-11-25T13:15:00.000Z'
 *                 capacity: 3
 *                 freePlaces: 2
 *                 mode: IN_PERSON
 *                 locationLabel: 'Sala 204, bud. B-1'
 *                 status: OPEN
 *                 bookable: true
 *                 unavailableReason: null
 *                 myBookingId: null
 *               - id: d0000000-0000-4000-8000-000000000002
 *                 startsAt: '2026-11-26T09:00:00.000Z'
 *                 endsAt: '2026-11-26T09:15:00.000Z'
 *                 capacity: 1
 *                 freePlaces: 0
 *                 mode: ONLINE
 *                 locationLabel: Microsoft Teams
 *                 status: OPEN
 *                 bookable: false
 *                 unavailableReason: FULL
 *                 myBookingId: e0000000-0000-4000-8000-000000000001
 *       400:
 *         description: weekStart is missing, has a wrong format or is not a Monday; or the id is not a UUID (VALIDATION_FAILED)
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
 *         description: Not a student (FORBIDDEN)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 403, code: FORBIDDEN, message: You do not have access to this resource }
 *       404:
 *         description: No such lecturer, or the id belongs to a student or an admin (NOT_FOUND)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *             example: { statusCode: 404, code: NOT_FOUND, message: Lecturer not found }
 */
lecturersRouter.get(
  '/:id/slots',
  validate(lecturerParamsSchema, 'params'),
  validate(slotsQuerySchema, 'query'),
  async (req, res) => {
    const slots = await listLecturerSlots(req.user.id, req.validated.params.id, req.validated.query.weekStart);
    res.json(slots);
  },
);
