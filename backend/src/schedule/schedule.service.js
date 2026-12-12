import { BookingStatus } from '@prisma/client';
import { getWeekRange } from '../common/time.js';
import { prisma } from '../db.js';

// the ScheduleSlot shape from the plan (section 4.2, point 5).
// location is the full location (also the Teams link): the slot belongs to this lecturer.
function toScheduleSlot(slot) {
  return {
    id: slot.id,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    capacity: slot.capacity,
    bookedCount: slot.bookedCount,
    mode: slot.mode,
    location: slot.location,
    status: slot.status,
    cancelReason: slot.cancelReason,
    bookings: slot.bookings,
  };
}

export async function getSchedule(lecturerId, weekStart) {
  const { from, to } = getWeekRange(weekStart);

  // ONE query: the slots (OPEN and CANCELLED) together with their confirmed bookings and students
  const slots = await prisma.slot.findMany({
    where: { lecturerId, startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: 'asc' },
    include: {
      bookings: {
        // cancelled bookings are history: the lecturer sees only who is coming
        where: { status: BookingStatus.CONFIRMED },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          topic: true,
          student: { select: { firstName: true, lastName: true, email: true } },
        },
      },
    },
  });

  return slots.map(toScheduleSlot);
}
