import { BookingStatus, OutboxStatus, OutboxType, Role, SlotStatus } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createBooking, createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

const UNKNOWN_SLOT_ID = 'd0000000-0000-4000-8000-000000000099';

function minutesFromNow(minutes) {
  return new Date(Date.now() + minutes * 60 * 1000);
}

// tomorrow (or later) at a full hour, so every test slot starts at a different time
function hoursFromNow(hours) {
  const date = minutesFromNow(24 * 60 + hours * 60);
  date.setUTCMinutes(0, 0, 0);
  return date;
}

async function loggedInStudent() {
  const student = await createUser({ role: Role.STUDENT, firstName: 'Anna', lastName: 'Nowak' });
  const agent = createTestAgent();
  await loginAs(agent, student.id);
  return { student, agent };
}

function bookSlot(agent, slotId, topic = 'Pytanie o projekt') {
  return agent.post('/api/v1/bookings').send({ slotId, topic });
}

describe('bookings API', () => {
  let lecturer;

  beforeEach(async () => {
    await cleanDatabase();
    lecturer = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /bookings', () => {
    it('books a place: 201, bookedCount 1 and one PENDING outbox row', async () => {
      const { student, agent } = await loggedInStudent();
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id });

      const response = await bookSlot(agent, slot.id);

      expect(response.status).toBe(201);
      expect(response.body.status).toBe(BookingStatus.CONFIRMED);
      expect(response.body.topic).toBe('Pytanie o projekt');
      expect(response.body.canCancel).toBe(true);
      expect(response.body.slot.id).toBe(slot.id);
      expect(response.body.slot.location).toBe('Sala 101');
      expect(response.body.lecturer).toEqual({
        id: lecturer.id,
        title: null,
        firstName: 'Jan',
        lastName: 'Kowalski',
      });

      const slotAfter = await prisma.slot.findUnique({ where: { id: slot.id } });
      expect(slotAfter.bookedCount).toBe(1);

      const outboxRows = await prisma.outboxEvent.findMany();
      expect(outboxRows).toHaveLength(1);
      expect(outboxRows[0]).toMatchObject({
        type: OutboxType.BOOKING_CONFIRMED,
        status: OutboxStatus.PENDING,
        bookingId: response.body.id,
        recipient: student.email,
      });
    });

    it('returns 409 SLOT_FULL when the only place is taken, and creates no outbox row', async () => {
      const { agent } = await loggedInStudent();
      const otherStudent = await createUser({ role: Role.STUDENT });
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 1 });
      await createBooking({ slotId: slot.id, studentId: otherStudent.id });

      const response = await bookSlot(agent, slot.id);

      expect(response.status).toBe(409);
      expect(response.body.code).toBe('SLOT_FULL');
      const slotAfter = await prisma.slot.findUnique({ where: { id: slot.id } });
      expect(slotAfter.bookedCount).toBe(1);
      expect(await prisma.outboxEvent.count()).toBe(0);
    });

    it('returns 409 ALREADY_BOOKED for a second booking of the same slot', async () => {
      const { agent } = await loggedInStudent();
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 2 });

      const first = await bookSlot(agent, slot.id);
      const second = await bookSlot(agent, slot.id);

      expect(first.status).toBe(201);
      expect(second.status).toBe(409);
      expect(second.body.code).toBe('ALREADY_BOOKED');
      const slotAfter = await prisma.slot.findUnique({ where: { id: slot.id } });
      expect(slotAfter.bookedCount).toBe(1);
      expect(await prisma.outboxEvent.count()).toBe(1);
    });

    it('returns 409 SLOT_UNAVAILABLE for a cancelled slot', async () => {
      const { agent } = await loggedInStudent();
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id });
      await prisma.slot.update({
        where: { id: slot.id },
        data: { status: SlotStatus.CANCELLED, cancelReason: 'Choroba prowadzącego' },
      });

      const response = await bookSlot(agent, slot.id);

      expect(response.status).toBe(409);
      expect(response.body.code).toBe('SLOT_UNAVAILABLE');
      expect(await prisma.outboxEvent.count()).toBe(0);
    });

    it('returns 409 SLOT_UNAVAILABLE for a slot starting in 10 minutes (booking closed)', async () => {
      const { agent } = await loggedInStudent();
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: minutesFromNow(10) });

      const response = await bookSlot(agent, slot.id);

      expect(response.status).toBe(409);
      expect(response.body.code).toBe('SLOT_UNAVAILABLE');
    });

    it('returns 404 NOT_FOUND for an unknown slot', async () => {
      const { agent } = await loggedInStudent();

      const response = await bookSlot(agent, UNKNOWN_SLOT_ID);

      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    });

    it('returns 422 MAX_ACTIVE_BOOKINGS_REACHED for the 4th upcoming booking', async () => {
      const { agent } = await loggedInStudent();
      const slots = [];
      for (let hour = 1; hour <= 4; hour++) {
        const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: hoursFromNow(hour) });
        slots.push(slot);
      }

      for (const slot of slots.slice(0, 3)) {
        const response = await bookSlot(agent, slot.id);
        expect(response.status).toBe(201);
      }
      const fourth = await bookSlot(agent, slots[3].id);

      expect(fourth.status).toBe(422);
      expect(fourth.body.code).toBe('MAX_ACTIVE_BOOKINGS_REACHED');
      const fourthSlot = await prisma.slot.findUnique({ where: { id: slots[3].id } });
      expect(fourthSlot.bookedCount).toBe(0);
    });

    it('returns 400 VALIDATION_FAILED for a topic shorter than 3 characters', async () => {
      const { agent } = await loggedInStudent();
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id });

      const response = await bookSlot(agent, slot.id, 'ab');

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
      expect(response.body.errors[0].field).toBe('topic');
    });

    it('lets the student book the same slot again after cancelling', async () => {
      const { agent } = await loggedInStudent();
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 1 });
      const first = await bookSlot(agent, slot.id);
      expect(first.status).toBe(201);

      // simulate the student's cancellation (the cancel endpoint comes in a later task)
      await prisma.booking.update({
        where: { id: first.body.id },
        data: { status: BookingStatus.CANCELLED_BY_STUDENT, cancelledAt: new Date() },
      });
      await prisma.slot.update({ where: { id: slot.id }, data: { bookedCount: 0 } });

      const second = await bookSlot(agent, slot.id);

      expect(second.status).toBe(201);
      expect(second.body.id).not.toBe(first.body.id);
      const slotAfter = await prisma.slot.findUnique({ where: { id: slot.id } });
      expect(slotAfter.bookedCount).toBe(1);
    });

    it('returns 403 FORBIDDEN for a lecturer', async () => {
      const agent = createTestAgent();
      await loginAs(agent, lecturer.id);
      const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id });

      const response = await bookSlot(agent, slot.id);

      expect(response.status).toBe(403);
      expect(response.body.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /bookings/mine', () => {
    // one booking of each kind for the logged-in student and one booking of another student
    async function createBookingsOfEveryKind(studentId) {
      // capacity 2: another student books this slot too
      const { slot: futureSlot } = await createOfficeHourWithSlot({
        lecturerId: lecturer.id,
        startsAt: hoursFromNow(1),
        capacity: 2,
      });
      const { slot: soonSlot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: minutesFromNow(30) });
      const { slot: pastSlot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: minutesFromNow(-24 * 60) });
      const { slot: cancelledSlot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id, startsAt: hoursFromNow(2) });

      const future = await createBooking({ slotId: futureSlot.id, studentId });
      const soon = await createBooking({ slotId: soonSlot.id, studentId });
      const past = await createBooking({ slotId: pastSlot.id, studentId });
      const cancelled = await createBooking({
        slotId: cancelledSlot.id,
        studentId,
        status: BookingStatus.CANCELLED_BY_LECTURER,
      });
      await prisma.booking.update({ where: { id: cancelled.id }, data: { cancelledAt: new Date() } });

      const otherStudent = await createUser({ role: Role.STUDENT });
      await createBooking({ slotId: futureSlot.id, studentId: otherStudent.id });

      return { future, soon, past, cancelled };
    }

    it('upcoming (the default scope): confirmed future bookings, soonest first; canCancel false 30 minutes before', async () => {
      const { student, agent } = await loggedInStudent();
      const { future, soon } = await createBookingsOfEveryKind(student.id);

      const response = await agent.get('/api/v1/bookings/mine');

      expect(response.status).toBe(200);
      expect(response.body.map((booking) => booking.id)).toEqual([soon.id, future.id]);
      expect(response.body[0].canCancel).toBe(false);
      expect(response.body[1].canCancel).toBe(true);
    });

    it('past: confirmed bookings that have already started', async () => {
      const { student, agent } = await loggedInStudent();
      const { past } = await createBookingsOfEveryKind(student.id);

      const response = await agent.get('/api/v1/bookings/mine?scope=past');

      expect(response.status).toBe(200);
      expect(response.body.map((booking) => booking.id)).toEqual([past.id]);
      expect(response.body[0].canCancel).toBe(false);
    });

    it('cancelled: bookings cancelled by the student or the lecturer', async () => {
      const { student, agent } = await loggedInStudent();
      const { cancelled } = await createBookingsOfEveryKind(student.id);

      const response = await agent.get('/api/v1/bookings/mine?scope=cancelled');

      expect(response.status).toBe(200);
      expect(response.body.map((booking) => booking.id)).toEqual([cancelled.id]);
      expect(response.body[0].status).toBe(BookingStatus.CANCELLED_BY_LECTURER);
      expect(response.body[0].canCancel).toBe(false);
    });

    it('returns 400 VALIDATION_FAILED for an unknown scope', async () => {
      const { agent } = await loggedInStudent();

      const response = await agent.get('/api/v1/bookings/mine?scope=old');

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    });
  });
});
