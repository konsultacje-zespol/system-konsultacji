import { BookingStatus, LocationMode } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { toBookingDto } from './booking-dto.js';

const CANCEL_CUTOFF_MINUTES = 60;

// a booking shaped like the result of prisma with include: { slot: { include: { lecturer: true } } }
function sampleBooking(changes = {}) {
  return {
    id: 'b0000000-0000-4000-8000-000000000001',
    slotId: 's0000000-0000-4000-8000-000000000001',
    studentId: 'a0000000-0000-4000-8000-000000000001',
    topic: 'Zadanie 3 z listy 5',
    status: BookingStatus.CONFIRMED,
    cancelReason: null,
    cancelledAt: null,
    createdAt: new Date('2026-11-20T10:00:00Z'),
    slot: {
      id: 's0000000-0000-4000-8000-000000000001',
      startsAt: new Date('2026-11-25T13:00:00Z'),
      endsAt: new Date('2026-11-25T13:15:00Z'),
      capacity: 2,
      bookedCount: 1,
      mode: LocationMode.ONLINE,
      location: 'https://teams.microsoft.com/l/meetup-join/abc',
      status: 'OPEN',
      lecturer: {
        id: 'a0000000-0000-4000-8000-000000000002',
        email: 'lecturer@demo.konsultacje.local',
        title: 'dr',
        firstName: 'Jan',
        lastName: 'Kowalski',
      },
    },
    ...changes,
  };
}

describe('toBookingDto', () => {
  it('returns exactly the BookingDto shape with the full location', () => {
    const now = new Date('2026-11-24T10:00:00Z');

    const dto = toBookingDto(sampleBooking(), now, CANCEL_CUTOFF_MINUTES);

    expect(dto).toEqual({
      id: 'b0000000-0000-4000-8000-000000000001',
      status: BookingStatus.CONFIRMED,
      topic: 'Zadanie 3 z listy 5',
      cancelReason: null,
      canCancel: true,
      cancellableUntil: new Date('2026-11-25T12:00:00Z'),
      slot: {
        id: 's0000000-0000-4000-8000-000000000001',
        startsAt: new Date('2026-11-25T13:00:00Z'),
        endsAt: new Date('2026-11-25T13:15:00Z'),
        mode: LocationMode.ONLINE,
        location: 'https://teams.microsoft.com/l/meetup-join/abc',
      },
      lecturer: {
        id: 'a0000000-0000-4000-8000-000000000002',
        title: 'dr',
        firstName: 'Jan',
        lastName: 'Kowalski',
      },
    });
  });

  it('canCancel is false exactly at the cut-off (60 min before the start)', () => {
    const now = new Date('2026-11-25T12:00:00Z');

    const dto = toBookingDto(sampleBooking(), now, CANCEL_CUTOFF_MINUTES);

    expect(dto.canCancel).toBe(false);
  });

  it('canCancel is true one minute before the cut-off', () => {
    const now = new Date('2026-11-25T11:59:00Z');

    const dto = toBookingDto(sampleBooking(), now, CANCEL_CUTOFF_MINUTES);

    expect(dto.canCancel).toBe(true);
  });

  it('canCancel is false for a cancelled booking even far before the start', () => {
    const now = new Date('2026-11-20T10:00:00Z');
    const booking = sampleBooking({ status: BookingStatus.CANCELLED_BY_LECTURER, cancelReason: 'Choroba prowadzącego' });

    const dto = toBookingDto(booking, now, CANCEL_CUTOFF_MINUTES);

    expect(dto.canCancel).toBe(false);
    expect(dto.cancelReason).toBe('Choroba prowadzącego');
  });
});
