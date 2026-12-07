import { describe, expect, it } from 'vitest';
import { parseEndOfDay, parseStartOfDay } from '../utils/date-range.js';

describe('date-range helpers', () => {
  it('parses YYYY-MM-DD in local timezone covering the full calendar day', () => {
    const start = parseStartOfDay('2026-12-07');
    const end = parseEndOfDay('2026-12-07');

    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(7);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);

    expect(end.getFullYear()).toBe(2026);
    expect(end.getMonth()).toBe(11);
    expect(end.getDate()).toBe(7);
    expect(end.getHours()).toBe(23);
    expect(end.getMinutes()).toBe(59);
    expect(end.getSeconds()).toBe(59);
    expect(end.getMilliseconds()).toBe(999);

    const recordTimestamp = new Date(2026, 11, 7, 11, 19, 14);
    expect(recordTimestamp >= start && recordTimestamp <= end).toBe(true);
  });
});
