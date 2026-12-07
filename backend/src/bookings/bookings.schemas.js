import { z } from 'zod';

// body of POST /bookings
export const createBookingSchema = z
  .object({
    slotId: z.string().uuid(),
    topic: z.string().trim().min(3).max(300),
  })
  .strict();

// query of GET /bookings/mine
export const mineQuerySchema = z.object({
  scope: z.enum(['upcoming', 'past', 'cancelled']).default('upcoming'),
});
