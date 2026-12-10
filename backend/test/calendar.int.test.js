import { BookingStatus, Role } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createBooking, createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

function calendarPath(bookingId) {
  return `/api/v1/bookings/${bookingId}/calendar.ics`;
}

describe('GET /bookings/:id/calendar.ics', () => {
  let lecturer;
  let slot;

  beforeEach(async () => {
    await cleanDatabase();
    lecturer = await createUser({ role: Role.LECTURER, firstName: 'Jan', lastName: 'Kowalski' });
    const created = await createOfficeHourWithSlot({ lecturerId: lecturer.id, capacity: 2 });
    slot = created.slot;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('own CONFIRMED booking: 200 with a calendar file', async () => {
    const student = await createUser({ role: Role.STUDENT });
    const booking = await createBooking({ slotId: slot.id, studentId: student.id });
    const agent = createTestAgent();
    await loginAs(agent, student.id);

    const response = await agent.get(calendarPath(booking.id));

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/calendar');
    expect(response.headers['content-disposition']).toContain('konsultacje.ics');
    expect(response.text).toContain('METHOD:PUBLISH');
    expect(response.text).toContain(`booking-${booking.id}@konsultacje.local`);
  });

  it("another student's booking: 404", async () => {
    const owner = await createUser({ role: Role.STUDENT });
    const otherStudent = await createUser({ role: Role.STUDENT });
    const booking = await createBooking({ slotId: slot.id, studentId: owner.id });
    const agent = createTestAgent();
    await loginAs(agent, otherStudent.id);

    const response = await agent.get(calendarPath(booking.id));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });

  it('cancelled booking: 404', async () => {
    const student = await createUser({ role: Role.STUDENT });
    const booking = await createBooking({
      slotId: slot.id,
      studentId: student.id,
      status: BookingStatus.CANCELLED_BY_STUDENT,
    });
    const agent = createTestAgent();
    await loginAs(agent, student.id);

    const response = await agent.get(calendarPath(booking.id));

    expect(response.status).toBe(404);
  });
});
