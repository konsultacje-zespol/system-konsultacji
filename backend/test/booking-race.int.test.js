import { BookingStatus, OutboxStatus, Role } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

// Race test (S2-DQ-1): many students book the same slot at the SAME moment, with real parallel
// HTTP requests (Promise.all). It proves that a slot is never overbooked and that a student cannot
// book the same slot twice, even when the requests arrive together.
// Every student gets their own agent, because an agent keeps one login cookie, like one browser.

const TOPIC = 'Pytanie o projekt';

// creates `count` students and logs each of them in on a separate agent
async function createLoggedInStudents(count) {
  const agents = [];

  for (let i = 1; i <= count; i++) {
    const student = await createUser({ role: Role.STUDENT, firstName: 'Student', lastName: `Numer${i}` });
    const agent = createTestAgent();
    await loginAs(agent, student.id);
    agents.push(agent);
  }

  return agents;
}

function bookSlot(agent, slotId) {
  return agent.post('/api/v1/bookings').send({ slotId, topic: TOPIC });
}

// sorts the responses into: created bookings (201) and error codes of the rest, e.g. { SLOT_FULL: 19 }
function summarize(responses) {
  const created = responses.filter((response) => response.status === 201);
  const errorCodes = {};

  for (const response of responses) {
    if (response.status === 201) {
      continue;
    }
    expect(response.status).toBe(409);
    errorCodes[response.body.code] = (errorCodes[response.body.code] || 0) + 1;
  }

  return { created, errorCodes };
}

// bookedCount must equal the number of CONFIRMED bookings and never be bigger than the capacity
async function expectSlotIsConsistent(slotId) {
  const slot = await prisma.slot.findUnique({ where: { id: slotId } });
  const confirmedCount = await prisma.booking.count({
    where: { slotId, status: BookingStatus.CONFIRMED },
  });

  expect(slot.bookedCount).toBe(confirmedCount);
  expect(slot.bookedCount).toBeLessThanOrEqual(slot.capacity);
}

// exactly one PENDING outbox row for every created booking, and no other rows
async function expectOneOutboxRowPerBooking(createdResponses) {
  const createdIds = createdResponses.map((response) => response.body.id).sort();
  const outboxRows = await prisma.outboxEvent.findMany();
  const outboxBookingIds = outboxRows.map((row) => row.bookingId).sort();

  expect(outboxRows.every((row) => row.status === OutboxStatus.PENDING)).toBe(true);
  expect(outboxBookingIds).toEqual(createdIds);
}

describe('booking race (parallel requests for one slot)', () => {
  let lecturer;

  beforeEach(async () => {
    await cleanDatabase();
    lecturer = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('capacity 1, 20 students: exactly one 201 and nineteen 409 SLOT_FULL', async () => {
    const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 1 });
    const agents = await createLoggedInStudents(20);

    const responses = await Promise.all(agents.map((agent) => bookSlot(agent, slot.id)));

    const { created, errorCodes } = summarize(responses);
    expect(created).toHaveLength(1);
    expect(errorCodes).toEqual({ SLOT_FULL: 19 });
    await expectSlotIsConsistent(slot.id);
    await expectOneOutboxRowPerBooking(created);
  });

  it('capacity 5, 20 students: exactly five 201 and fifteen 409 SLOT_FULL', async () => {
    const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 5 });
    const agents = await createLoggedInStudents(20);

    const responses = await Promise.all(agents.map((agent) => bookSlot(agent, slot.id)));

    const { created, errorCodes } = summarize(responses);
    expect(created).toHaveLength(5);
    expect(errorCodes).toEqual({ SLOT_FULL: 15 });
    await expectSlotIsConsistent(slot.id);
    await expectOneOutboxRowPerBooking(created);
  });

  // capacity 5 on purpose: with capacity 1 the other requests would get SLOT_FULL,
  // because the slot is already full when they get their turn
  it('capacity 5, one student sends 5 requests at once: one 201 and four 409 ALREADY_BOOKED', async () => {
    const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 5 });
    const [agent] = await createLoggedInStudents(1);

    const responses = await Promise.all([1, 2, 3, 4, 5].map(() => bookSlot(agent, slot.id)));

    const { created, errorCodes } = summarize(responses);
    expect(created).toHaveLength(1);
    expect(errorCodes).toEqual({ ALREADY_BOOKED: 4 });
    const slotAfter = await prisma.slot.findUnique({ where: { id: slot.id } });
    expect(slotAfter.bookedCount).toBe(1);
    await expectSlotIsConsistent(slot.id);
    await expectOneOutboxRowPerBooking(created);
  });
});
