import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// query of GET /lecturer/schedule (getWeekRange checks that it is a real Monday)
export const scheduleQuerySchema = z.object({
  weekStart: z.string().regex(DATE_REGEX, 'weekStart must have the format YYYY-MM-DD'),
});
