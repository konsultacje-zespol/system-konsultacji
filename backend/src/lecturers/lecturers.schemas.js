import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// query of GET /lecturers
export const searchQuerySchema = z.object({
  search: z.string().max(100).optional(),
});

// params of GET /lecturers/:id and GET /lecturers/:id/slots
export const lecturerParamsSchema = z.object({
  id: z.string().uuid(),
});

// query of GET /lecturers/:id/slots (getWeekRange checks that it is a real Monday)
export const slotsQuerySchema = z.object({
  weekStart: z.string().regex(DATE_REGEX, 'weekStart must have the format YYYY-MM-DD'),
});
