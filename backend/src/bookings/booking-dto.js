import { BookingStatus } from '@prisma/client';
import { subMinutes } from 'date-fns';

// turns a booking (with slot and slot.lecturer included) into the BookingDto from the plan (section 4.2, point 5).
// slot.location is the full location: the owner of the booking may see the teams link.
export function toBookingDto(booking, now, cancelCutoffMinutes) {
  const slot = booking.slot;
  const lecturer = slot.lecturer;

  // a student can cancel until cancelCutoffMinutes (60) before the start
  const cancellableUntil = subMinutes(slot.startsAt, cancelCutoffMinutes);
  const canCancel = booking.status === BookingStatus.CONFIRMED && now < cancellableUntil;

  return {
    id: booking.id,
    status: booking.status,
    topic: booking.topic,
    cancelReason: booking.cancelReason,
    canCancel,
    cancellableUntil,
    slot: {
      id: slot.id,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      mode: slot.mode,
      location: slot.location,
    },
    lecturer: {
      id: lecturer.id,
      title: lecturer.title,
      firstName: lecturer.firstName,
      lastName: lecturer.lastName,
    },
  };
}
