import { BookingStatus, OutboxType, Prisma, SlotStatus } from '@prisma/client';
import { addMinutes } from 'date-fns';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { AppError, ErrorCode } from '../errors.js';
import { toBookingDto } from './booking-dto.js';

const MY_BOOKINGS_LIMIT = 50;

// every booking we return needs its slot and the slot's lecturer for the dto
const BOOKING_INCLUDE = { slot: { include: { lecturer: true } } };

// a. a student may have at most MAX_ACTIVE_BOOKINGS_PER_STUDENT (3) future confirmed bookings
async function checkActiveBookingsLimit(tx, studentId, now) {
  const activeCount = await tx.booking.count({
    where: {
      studentId,
      status: BookingStatus.CONFIRMED,
      slot: { startsAt: { gt: now } },
    },
  });

  if (activeCount >= config.MAX_ACTIVE_BOOKINGS_PER_STUDENT) {
    throw new AppError(
      ErrorCode.MAX_ACTIVE_BOOKINGS_REACHED,
      `You already have ${config.MAX_ACTIVE_BOOKINGS_PER_STUDENT} upcoming bookings`,
    );
  }
}

// b. a cancelled booking does not count, so the student can book the same slot again
async function checkNotAlreadyBooked(tx, studentId, slotId) {
  const existing = await tx.booking.findFirst({
    where: { studentId, slotId, status: BookingStatus.CONFIRMED },
  });

  if (existing) {
    throw new AppError(ErrorCode.ALREADY_BOOKED, 'You have already booked this slot');
  }
}

// c + d. takes one place in the slot. the check and the increment are ONE sql update,
// so two parallel requests for the last place cannot both win (plan, section 2.1.A).
async function takePlaceInSlot(tx, slotId, now) {
  const bookingClosesAt = addMinutes(now, config.BOOKING_CUTOFF_MINUTES);

  const { count } = await tx.slot.updateMany({
    where: {
      id: slotId,
      status: SlotStatus.OPEN,
      startsAt: { gt: bookingClosesAt },
      bookedCount: { lt: prisma.slot.fields.capacity }, // compares with the capacity column
    },
    data: { bookedCount: { increment: 1 } },
  });

  if (count === 1) {
    return;
  }

  // nothing was updated: read the slot to tell the student why
  const slot = await tx.slot.findUnique({ where: { id: slotId } });
  if (!slot) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Slot not found');
  }
  if (slot.status === SlotStatus.CANCELLED || slot.startsAt <= bookingClosesAt) {
    throw new AppError(ErrorCode.SLOT_UNAVAILABLE, 'This slot can no longer be booked');
  }
  throw new AppError(ErrorCode.SLOT_FULL, 'This slot is full');
}

export async function createBooking(studentId, data, now = new Date()) {
  let booking;

  try {
    booking = await prisma.$transaction(
      async (tx) => {
        await checkActiveBookingsLimit(tx, studentId, now);
        await checkNotAlreadyBooked(tx, studentId, data.slotId);
        // lock order: the slot is updated first, the booking is created after it
        await takePlaceInSlot(tx, data.slotId, now);

        const createdBooking = await tx.booking.create({
          data: {
            slotId: data.slotId,
            studentId,
            topic: data.topic,
            status: BookingStatus.CONFIRMED,
          },
          include: BOOKING_INCLUDE,
        });

        // the e-mail is sent later by the outbox worker, never during the request
        const student = await tx.user.findUnique({ where: { id: studentId } });
        await tx.outboxEvent.create({
          data: {
            type: OutboxType.BOOKING_CONFIRMED,
            bookingId: createdBooking.id,
            recipient: student.email,
          },
        });

        return createdBooking;
      },
      { maxWait: 10000, timeout: 10000 },
    );
  } catch (error) {
    // two parallel requests of the same student: the partial unique index uq_bookings_active
    // rejects the second insert (P2002) and the whole transaction is rolled back
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(ErrorCode.ALREADY_BOOKED, 'You have already booked this slot');
    }
    throw error;
  }

  return toBookingDto(booking, now, config.CANCEL_CUTOFF_MINUTES);
}

function whereForScope(studentId, scope, now) {
  if (scope === 'upcoming') {
    return { studentId, status: BookingStatus.CONFIRMED, slot: { startsAt: { gt: now } } };
  }
  if (scope === 'past') {
    return { studentId, status: BookingStatus.CONFIRMED, slot: { startsAt: { lte: now } } };
  }
  return {
    studentId,
    status: { in: [BookingStatus.CANCELLED_BY_STUDENT, BookingStatus.CANCELLED_BY_LECTURER] },
  };
}

function orderByForScope(scope) {
  if (scope === 'upcoming') {
    return { slot: { startsAt: 'asc' } };
  }
  if (scope === 'past') {
    return { slot: { startsAt: 'desc' } };
  }
  return { cancelledAt: 'desc' };
}

export async function listMyBookings(studentId, scope, now = new Date()) {
  const bookings = await prisma.booking.findMany({
    where: whereForScope(studentId, scope, now),
    orderBy: orderByForScope(scope),
    take: MY_BOOKINGS_LIMIT,
    include: BOOKING_INCLUDE,
  });

  return bookings.map((booking) => toBookingDto(booking, now, config.CANCEL_CUTOFF_MINUTES));
}
