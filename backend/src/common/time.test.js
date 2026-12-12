import { describe, expect, it } from 'vitest';
import { ErrorCode } from '../errors.js';
import { getWeekRange } from './time.js';

describe('getWeekRange', () => {
  it('a normal winter week: Monday 00:00 Polish time is 23:00 UTC the day before', () => {
    const { from, to } = getWeekRange('2026-11-23');

    expect(from).toEqual(new Date('2026-11-22T23:00:00Z'));
    expect(to).toEqual(new Date('2026-11-29T23:00:00Z'));
  });

  it('the week right after the clock change (25.10) starts at 23:00 UTC', () => {
    const { from } = getWeekRange('2026-10-26');

    expect(from).toEqual(new Date('2026-10-25T23:00:00Z'));
  });

  it('the week with the clock change ends at 23:00 UTC (it is 169 hours long)', () => {
    const { from, to } = getWeekRange('2026-10-19');

    // Monday 19.10 00:00 is still summer time (UTC+2)
    expect(from).toEqual(new Date('2026-10-18T22:00:00Z'));
    expect(to).toEqual(new Date('2026-10-25T23:00:00Z'));
  });

  it('a Tuesday → VALIDATION_FAILED', () => {
    expect(() => getWeekRange('2026-10-27')).toThrow(expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }));
  });

  it('a date that does not exist → VALIDATION_FAILED', () => {
    expect(() => getWeekRange('2026-02-30')).toThrow(expect.objectContaining({ code: ErrorCode.VALIDATION_FAILED }));
  });
});
