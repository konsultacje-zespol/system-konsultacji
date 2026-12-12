import { SlotStatus } from '@prisma/client';
import { addMinutes } from 'date-fns';

// tells the student whether a slot can be booked and, if not, why.
// the order matters: a cancelled slot is shown as "cancelled" even when it is also full.
export function getSlotAvailability(slot, now, bookingCutoffMinutes) {
  if (slot.status === SlotStatus.CANCELLED) {
    return { bookable: false, unavailableReason: 'CANCELLED' };
  }
  if (slot.bookedCount >= slot.capacity) {
    return { bookable: false, unavailableReason: 'FULL' };
  }
  // booking closes bookingCutoffMinutes (15) before the start
  if (slot.startsAt <= addMinutes(now, bookingCutoffMinutes)) {
    return { bookable: false, unavailableReason: 'CLOSED' };
  }
  return { bookable: true, unavailableReason: null };
}
