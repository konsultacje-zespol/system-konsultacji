import { BookingStatus, LocationMode, Role, SlotStatus } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createBooking, createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// adds days to a 'YYYY-MM-DD' string
function addDays(date, days) {
  const result = new Date(date + 'T00:00:00Z');
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

// a Monday at least a week ahead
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

describe('schedule API', () => {
  let lecturer;
  let agent;
  let weekStart;

  beforeEach(async () => {
    await cleanDatabase();
    lecturer = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });
    agent = createTestAgent();
    await loginAs(agent, lecturer.id);
    weekStart = upcomingMonday();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function getSchedule(week = weekStart) {
    return agent.get('/api/v1/lecturer/schedule').query({ weekStart: week });
  }

  it('returns a slot with only its CONFIRMED bookings, in the ScheduleSlot shape', async () => {
    const anna = await createUser({ role: Role.STUDENT, firstName: 'Anna', lastName: 'Nowak' });
    const piotr = await createUser({ role: Role.STUDENT, firstName: 'Piotr', lastName: 'Wiśniewski' });
    const ewa = await createUser({ role: Role.STUDENT, firstName: 'Ewa', lastName: 'Zając' });
    const { slot } = await createOfficeHourWithSlot({
      lecturerId: lecturer.id,
      startsAt: dayInWeek(weekStart, 2, 12),
      capacity: 3,
    });
    const annaBooking = await createBooking({ slotId: slot.id, studentId: anna.id });
    const piotrBooking = await createBooking({ slotId: slot.id, studentId: piotr.id });
    await createBooking({ slotId: slot.id, studentId: ewa.id, status: BookingStatus.CANCELLED_BY_STUDENT });

    const response = await getSchedule();

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      {
        id: slot.id,
        startsAt: slot.startsAt.toISOString(),
        endsAt: slot.endsAt.toISOString(),
        capacity: 3,
        bookedCount: 2,
        mode: LocationMode.IN_PERSON,
        location: 'Sala 101',
        status: SlotStatus.OPEN,
        cancelReason: null,
        // arrayContaining: the two bookings may have the same createdAt millisecond, so we do not check their order
        bookings: expect.arrayContaining([
          {
            id: annaBooking.id,
            topic: 'Pytanie o projekt',
            student: { firstName: 'Anna', lastName: 'Nowak', email: anna.email },
          },
          {
            id: piotrBooking.id,
            topic: 'Pytanie o projekt',
            student: { firstName: 'Piotr', lastName: 'Wiśniewski', email: piotr.email },
          },
        ]),
      },
    ]);
    expect(response.body[0].bookings).toHaveLength(2);
  });

  it('does not return another lecturer\'s slot or a slot from the next week; slots are ordered by start', async () => {
    const otherLecturer = await createUser({ role: Role.LECTURER, firstName: 'Ewa', lastName: 'Zielińska' });
    const { slot: friday } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: dayInWeek(weekStart, 4, 12) });
    const { slot: monday } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: dayInWeek(weekStart, 0, 12) });
    await createOfficeHourWithSlot({ lecturerId: otherLecturer.id, startsAt: dayInWeek(weekStart, 1, 12) });
    await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: dayInWeek(weekStart, 7, 12) });

    const response = await getSchedule();

    expect(response.status).toBe(200);
    expect(response.body.map((slot) => slot.id)).toEqual([monday.id, friday.id]);
  });

  it('returns a cancelled slot with its reason and the full Teams link of an online slot', async () => {
    const teamsLink = 'https://teams.microsoft.com/l/meetup-join/abc';
    const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: dayInWeek(weekStart, 2, 12) });
    await prisma.slot.update({
      where: { id: slot.id },
      data: {
        mode: LocationMode.ONLINE,
        location: teamsLink,
        status: SlotStatus.CANCELLED,
        cancelReason: 'Choroba prowadzącego',
      },
    });

    const response = await getSchedule();

    expect(response.status).toBe(200);
    expect(response.body[0]).toMatchObject({
      location: teamsLink,
      status: SlotStatus.CANCELLED,
      cancelReason: 'Choroba prowadzącego',
      bookings: [],
    });
  });

  it('returns 400 VALIDATION_FAILED when weekStart is a Tuesday', async () => {
    const response = await getSchedule(addDays(weekStart, 1));

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_FAILED');
  });

  it('returns 403 FORBIDDEN for a student', async () => {
    const student = await createUser({ role: Role.STUDENT });
    const studentAgent = createTestAgent();
    await loginAs(studentAgent, student.id);

    const response = await studentAgent.get('/api/v1/lecturer/schedule').query({ weekStart });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });
});
