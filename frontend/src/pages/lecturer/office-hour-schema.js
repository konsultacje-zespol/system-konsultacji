import { z } from 'zod';
import { formatInTimeZone } from 'date-fns-tz';
import { APP_TIMEZONE } from '../../lib/dates.js';

// The same rules as in the backend (office-hours.schemas.js and office-hours.service.js).
// The backend checks them again - here they only give the lecturer a quick message under the field.
// Every message is a translation key; the page shows it with t(message).

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}$/;
const SLOT_DURATIONS = [10, 15, 20, 30, 45, 60];
const EARLIEST_TIME = '06:00';
const LATEST_TIME = '22:00';
const MAX_RANGE_DAYS = 140;
const DAY_MS = 24 * 60 * 60 * 1000;

const ERRORS = 'lecturer.newOfficeHour.errors.';

function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function daysBetween(startDate, endDate) {
  const start = new Date(startDate + 'T00:00:00Z');
  const end = new Date(endDate + 'T00:00:00Z');
  return (end.getTime() - start.getTime()) / DAY_MS;
}

function addError(context, field, key) {
  context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: ERRORS + key });
}

function checkDates(values, context) {
  // "today" is counted in Polish time, like in the backend
  const today = formatInTimeZone(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
  if (values.startDate < today) {
    addError(context, 'startDate', 'dateInPast');
  }

  // a one-off office hour has only one date, so the rest does not apply
  if (values.recurrence === 'ONCE') {
    return;
  }

  if (values.weekdays.length === 0) {
    addError(context, 'weekdays', 'weekdaysRequired');
  }
  if (!DATE_REGEX.test(values.endDate)) {
    addError(context, 'endDate', 'endDateRequired');
    return;
  }
  if (values.endDate < values.startDate) {
    addError(context, 'endDate', 'endBeforeStart');
    return;
  }
  if (daysBetween(values.startDate, values.endDate) > MAX_RANGE_DAYS) {
    addError(context, 'endDate', 'rangeTooLong');
  }
}

function checkTimes(values, context) {
  const startMinute = timeToMinutes(values.startTime);
  const endMinute = timeToMinutes(values.endTime);

  if (startMinute < timeToMinutes(EARLIEST_TIME)) {
    addError(context, 'startTime', 'timeOutOfRange');
    return;
  }
  if (endMinute > timeToMinutes(LATEST_TIME)) {
    addError(context, 'endTime', 'timeOutOfRange');
    return;
  }
  if (startMinute >= endMinute) {
    addError(context, 'endTime', 'startAfterEnd');
    return;
  }
  // e.g. 14:00–14:50 cannot be split into 15-minute slots
  if ((endMinute - startMinute) % values.slotDurationMin !== 0) {
    addError(context, 'endTime', 'notDivisible');
  }
}

function checkLocation(values, context) {
  // only a https:// link is safe to show as a clickable "Join on Teams" link
  if (values.mode === 'ONLINE' && !values.location.startsWith('https://')) {
    addError(context, 'location', 'onlineLinkHttps');
  }
}

export const officeHourSchema = z
  .object({
    recurrence: z.enum(['ONCE', 'WEEKLY']),
    startDate: z.string().regex(DATE_REGEX, ERRORS + 'dateRequired'),
    // endDate and weekdays are used only for WEEKLY, so they are checked in checkDates
    endDate: z.string(),
    weekdays: z.array(z.string()),
    startTime: z.string().regex(TIME_REGEX, ERRORS + 'timeRequired'),
    endTime: z.string().regex(TIME_REGEX, ERRORS + 'timeRequired'),
    slotDurationMin: z
      .number({ invalid_type_error: ERRORS + 'slotDuration' })
      .refine((minutes) => SLOT_DURATIONS.includes(minutes), ERRORS + 'slotDuration'),
    capacity: z
      .number({ invalid_type_error: ERRORS + 'capacity' })
      .int(ERRORS + 'capacity')
      .min(1, ERRORS + 'capacity')
      .max(20, ERRORS + 'capacity'),
    mode: z.enum(['IN_PERSON', 'ONLINE']),
    location: z
      .string()
      .trim()
      .min(2, ERRORS + 'locationRequired')
      .max(500, ERRORS + 'locationTooLong'),
    note: z
      .string()
      .trim()
      .max(500, ERRORS + 'noteTooLong'),
  })
  // rules that compare fields with each other; Zod runs them only when every field above is valid
  .superRefine((values, context) => {
    checkDates(values, context);
    checkTimes(values, context);
    checkLocation(values, context);
  });
