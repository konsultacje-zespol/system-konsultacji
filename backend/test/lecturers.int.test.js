import { LocationMode, Role, SlotStatus } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createBooking, createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

const UNKNOWN_ID = 'a0000000-0000-4000-8000-000000000099';
const DAY_MS = 24 * 60 * 60 * 1000;

// adds days to a 'YYYY-MM-DD' string
function addDays(date, days) {
  const result = new Date(date + 'T00:00:00Z');
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

// a Monday at least a week ahead, so no slot in that week is closed for booking
function upcomingMonday() {
  let date = addDays(new Date().toISOString().slice(0, 10), 7);
  while (new Date(date + 'T00:00:00Z').getUTCDay() !== 1) {
    date = addDays(date, 1);
  }
  return date;
}

// a moment inside the week: dayIndex 0 = Monday … 6 = Sunday, at the given UTC hour
function dayInWeek(weekStart, dayIndex, utcHour) {
  return new Date(new Date(weekStart + 'T00:00:00Z').getTime() + dayIndex * DAY_MS + utcHour * 60 * 60 * 1000);
}

async function loggedInStudent() {
  const student = await createUser({ role: Role.STUDENT, firstName: 'Anna', lastName: 'Nowak' });
  const agent = createTestAgent();
  await loginAs(agent, student.id);
  return { student, agent };
}

describe('lecturers API', () => {
  beforeEach(async () => {
    await cleanDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /lecturers', () => {
    let lukasiewicz;
    let kowalski;

    beforeEach(async () => {
      lukasiewicz = await createUser({ role: Role.LECTURER, firstName: 'Maria', lastName: 'Łukasiewicz' });
      kowalski = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });
      // a student with the same last name must never appear in the results
      await createUser({ role: Role.STUDENT, firstName: 'Piotr', lastName: 'Łukasiewicz' });
    });

    it('"lukasiewicz" (without Polish characters) finds prof. Łukasiewicz and not the student', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get('/api/v1/lecturers?search=lukasiewicz');

      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        { id: lukasiewicz.id, title: null, firstName: 'Maria', lastName: 'Łukasiewicz', department: null },
      ]);
    });

    it('"ŁUKA" (upper case, part of the name) finds prof. Łukasiewicz', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get('/api/v1/lecturers').query({ search: 'ŁUKA' });

      expect(response.status).toBe(200);
      expect(response.body.map((lecturer) => lecturer.id)).toEqual([lukasiewicz.id]);
    });

    it('without search returns all lecturers alphabetically and no students', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get('/api/v1/lecturers');

      expect(response.status).toBe(200);
      expect(response.body.map((lecturer) => lecturer.id)).toEqual([kowalski.id, lukasiewicz.id]);
    });

    it('returns 400 VALIDATION_FAILED for a search longer than 100 characters', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get('/api/v1/lecturers').query({ search: 'a'.repeat(101) });

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    });

    it('returns 403 FORBIDDEN for a lecturer', async () => {
      const agent = createTestAgent();
      await loginAs(agent, kowalski.id);

      const response = await agent.get('/api/v1/lecturers');

      expect(response.status).toBe(403);
      expect(response.body.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /lecturers/:id', () => {
    it('returns the lecturer', async () => {
      const { agent } = await loggedInStudent();
      const lecturer = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });

      const response = await agent.get(`/api/v1/lecturers/${lecturer.id}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: lecturer.id,
        title: null,
        firstName: 'Jan',
        lastName: 'Kowalski',
        department: null,
      });
    });

    it('returns 404 NOT_FOUND for the id of a student', async () => {
      const { student, agent } = await loggedInStudent();

      const response = await agent.get(`/api/v1/lecturers/${student.id}`);

      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    });

    it('returns 404 NOT_FOUND for an unknown id', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get(`/api/v1/lecturers/${UNKNOWN_ID}`);

      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /lecturers/:id/slots', () => {
    let lecturer;
    let weekStart;

    beforeEach(async () => {
      lecturer = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });
      weekStart = upcomingMonday();
    });

    function getSlots(agent, lecturerId = lecturer.id, week = weekStart) {
      return agent.get(`/api/v1/lecturers/${lecturerId}/slots`).query({ weekStart: week });
    }

    it('returns only this lecturer\'s slots of this week, ordered by start, in the StudentSlot shape', async () => {
      const { agent } = await loggedInStudent();
      const otherLecturer = await createUser({ role: Role.LECTURER, firstName: 'Ewa', lastName: 'Zielińska' });

      const { slot: wednesday } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: dayInWeek(weekStart, 2, 12),
        capacity: 3,
      });
      const { slot: monday } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: dayInWeek(weekStart, 0, 12) });
      // not returned: another lecturer, and the next week
      await createOfficeHourWithSlot({ lecturerId: otherLecturer.id, startsAt: dayInWeek(weekStart, 1, 12) });
      await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: dayInWeek(weekStart, 7, 12) });

      const response = await getSlots(agent);

      expect(response.status).toBe(200);
      expect(response.body.map((slot) => slot.id)).toEqual([monday.id, wednesday.id]);
      expect(response.body[1]).toEqual({
        id: wednesday.id,
        startsAt: wednesday.startsAt.toISOString(),
        endsAt: wednesday.endsAt.toISOString(),
        capacity: 3,
        freePlaces: 3,
        mode: LocationMode.IN_PERSON,
        locationLabel: 'Sala 101',
        status: SlotStatus.OPEN,
        bookable: true,
        unavailableReason: null,
        myBookingId: null,
      });
    });

    it('an ONLINE slot shows "Microsoft Teams" and never the Teams link', async () => {
      const { agent } = await loggedInStudent();
      const { officeHour, slot } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: dayInWeek(weekStart, 2, 12),
      });
      const teamsLink = 'https://teams.microsoft.com/l/meetup-join/abc';
      await prisma.officeHour.update({
        where: { id: officeHour.id },
        data: { mode: LocationMode.ONLINE, location: teamsLink },
      });
      await prisma.slot.update({ where: { id: slot.id }, data: { mode: LocationMode.ONLINE, location: teamsLink } });

      const response = await getSlots(agent);

      expect(response.status).toBe(200);
      expect(response.body[0].mode).toBe(LocationMode.ONLINE);
      expect(response.body[0].locationLabel).toBe('Microsoft Teams');
      expect(response.text).not.toContain('https://');
    });

    it('shows full and cancelled slots with the reason', async () => {
      const { agent } = await loggedInStudent();
      const otherStudent = await createUser({ role: Role.STUDENT });
      const { slot: fullSlot } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: dayInWeek(weekStart, 1, 12),
      });
      await createBooking({ slotId: fullSlot.id, studentId: otherStudent.id });
      const { slot: cancelledSlot } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: dayInWeek(weekStart, 2, 12),
      });
      await prisma.slot.update({
        where: { id: cancelledSlot.id },
        data: { status: SlotStatus.CANCELLED, cancelReason: 'Choroba prowadzącego' },
      });

      const response = await getSlots(agent);

      expect(response.status).toBe(200);
      expect(response.body[0]).toMatchObject({ freePlaces: 0, bookable: false, unavailableReason: 'FULL' });
      expect(response.body[1]).toMatchObject({
        status: SlotStatus.CANCELLED,
        bookable: false,
        unavailableReason: 'CANCELLED',
      });
    });

    it('myBookingId is set only for the caller\'s own booking', async () => {
      const { student, agent } = await loggedInStudent();
      const otherStudent = await createUser({ role: Role.STUDENT });
      const { slot: sharedSlot } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: dayInWeek(weekStart, 1, 12),
        capacity: 2,
      });
      const { slot: otherSlot } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: dayInWeek(weekStart, 2, 12),
        capacity: 2,
      });
      const myBooking = await createBooking({ slotId: sharedSlot.id, studentId: student.id });
      await createBooking({ slotId: sharedSlot.id, studentId: otherStudent.id });
      await createBooking({ slotId: otherSlot.id, studentId: otherStudent.id });

      const response = await getSlots(agent);

      expect(response.status).toBe(200);
      expect(response.body[0].myBookingId).toBe(myBooking.id);
      expect(response.body[0].freePlaces).toBe(0);
      expect(response.body[1].myBookingId).toBeNull();
      expect(response.body[1].freePlaces).toBe(1);
    });

    it('returns 400 VALIDATION_FAILED when weekStart is a Tuesday', async () => {
      const { agent } = await loggedInStudent();

      const response = await getSlots(agent, lecturer.id, addDays(weekStart, 1));

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    });

    it('returns 400 VALIDATION_FAILED when weekStart is missing', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get(`/api/v1/lecturers/${lecturer.id}/slots`);

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    });

    it('returns 404 NOT_FOUND for the id of a student', async () => {
      const { student, agent } = await loggedInStudent();

      const response = await getSlots(agent, student.id);

      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    });
  });
});
