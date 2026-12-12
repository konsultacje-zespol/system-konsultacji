import { BookingStatus, LocationMode, Role } from '@prisma/client';
import { normalizeSearchText } from '../common/search-name.js';
import { getWeekRange } from '../common/time.js';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { AppError, ErrorCode } from '../errors.js';
import { getSlotAvailability } from './slot-availability.js';

const MAX_LECTURERS = 50;

// the only lecturer fields a student sees (never the e-mail)
const LECTURER_FIELDS = { id: true, title: true, firstName: true, lastName: true, department: true };

export async function searchLecturers(search = '') {
  const where = { role: Role.LECTURER };

  // the same normalization as the searchName column, so "ŁUKA" and "luka" find "Łukasiewicz"
  const searchText = normalizeSearchText(search);
  if (searchText !== '') {
    where.searchName = { contains: searchText };
  }

  return prisma.user.findMany({
    where,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    take: MAX_LECTURERS,
    select: LECTURER_FIELDS,
  });
}

export async function getLecturer(lecturerId) {
  const lecturer = await prisma.user.findFirst({
    where: { id: lecturerId, role: Role.LECTURER },
    select: LECTURER_FIELDS,
  });

  // a student's or an admin's id looks exactly like a missing one
  if (!lecturer) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Lecturer not found');
  }
  return lecturer;
}

// the StudentSlot shape from the plan (section 4.2, point 5).
// for an online slot we return only the label: the Teams link is shown only to students who booked it.
function toStudentSlot(slot, myBookingId, now) {
  const { bookable, unavailableReason } = getSlotAvailability(slot, now, config.BOOKING_CUTOFF_MINUTES);
  const locationLabel = slot.mode === LocationMode.ONLINE ? 'Microsoft Teams' : slot.location;

  return {
    id: slot.id,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    capacity: slot.capacity,
    freePlaces: slot.capacity - slot.bookedCount,
    mode: slot.mode,
    locationLabel,
    status: slot.status,
    bookable,
    unavailableReason,
    myBookingId,
  };
}

export async function listLecturerSlots(studentId, lecturerId, weekStart, now = new Date()) {
  const { from, to } = getWeekRange(weekStart);
  await getLecturer(lecturerId);

  // OPEN and CANCELLED slots: the student should see that a slot was cancelled
  const slots = await prisma.slot.findMany({
    where: { lecturerId, startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: 'asc' },
  });

  // one query for all of the student's bookings in these slots, instead of one query per slot
  const myBookings = await prisma.booking.findMany({
    where: {
      studentId,
      status: BookingStatus.CONFIRMED,
      slotId: { in: slots.map((slot) => slot.id) },
    },
    select: { id: true, slotId: true },
  });

  return slots.map((slot) => {
    const myBooking = myBookings.find((booking) => booking.slotId === slot.id);
    const myBookingId = myBooking ? myBooking.id : null;
    return toStudentSlot(slot, myBookingId, now);
  });
}
