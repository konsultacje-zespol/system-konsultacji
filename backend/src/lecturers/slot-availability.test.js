import { SlotStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { getSlotAvailability } from './slot-availability.js';

const BOOKING_CUTOFF_MINUTES = 15;
const NOW = new Date('2026-11-25T10:00:00Z');

function sampleSlot(changes = {}) {
  return {
    status: SlotStatus.OPEN,
    capacity: 2,
    bookedCount: 1,
    startsAt: new Date('2026-11-25T13:00:00Z'),
    ...changes,
  };
}

describe('getSlotAvailability', () => {
  it('an open slot with a free place far in the future is bookable', () => {
    const result = getSlotAvailability(sampleSlot(), NOW, BOOKING_CUTOFF_MINUTES);

    expect(result).toEqual({ bookable: true, unavailableReason: null });
  });

  it('a cancelled slot → CANCELLED, even when it is also full', () => {
    const slot = sampleSlot({ status: SlotStatus.CANCELLED, bookedCount: 2 });

    const result = getSlotAvailability(slot, NOW, BOOKING_CUTOFF_MINUTES);

    expect(result).toEqual({ bookable: false, unavailableReason: 'CANCELLED' });
  });

  it('a full slot → FULL, even when booking is already closed', () => {
    const slot = sampleSlot({ bookedCount: 2, startsAt: new Date('2026-11-25T10:05:00Z') });

    const result = getSlotAvailability(slot, NOW, BOOKING_CUTOFF_MINUTES);

    expect(result).toEqual({ bookable: false, unavailableReason: 'FULL' });
  });

  it('a slot starting exactly 15 minutes from now → CLOSED', () => {
    const slot = sampleSlot({ startsAt: new Date('2026-11-25T10:15:00Z') });

    const result = getSlotAvailability(slot, NOW, BOOKING_CUTOFF_MINUTES);

    expect(result).toEqual({ bookable: false, unavailableReason: 'CLOSED' });
  });
});
