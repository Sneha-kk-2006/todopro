import { describe, expect, it } from 'vitest';
import {
  addDays,
  atTime,
  endOfDay,
  formatDateLabel,
  formatDueInSentence,
  formatDueLabel,
  formatTime,
  fromDateTimeInputs,
  isSameDay,
  startOfDay,
  toDateInputValue,
  toTimeInputValue,
  todayAt7pm,
  tomorrowAt9am,
} from './date';

const NOW = new Date(2026, 11, 23, 18, 30, 0, 0).getTime();

describe('date helpers', () => {
  it('computes start and end of day and adds days across month boundaries', () => {
    expect(new Date(startOfDay(NOW)).getHours()).toBe(0);
    expect(new Date(endOfDay(NOW)).getHours()).toBe(23);
    expect(endOfDay(NOW) - startOfDay(NOW)).toBe(86_399_999);
    const nextMonth = addDays(new Date(2026, 11, 31, 12).getTime(), 1);
    expect(new Date(nextMonth).getMonth()).toBe(0);
    expect(new Date(nextMonth).getDate()).toBe(1);
    expect(isSameDay(NOW, startOfDay(NOW))).toBe(true);
    expect(isSameDay(NOW, addDays(NOW, 1))).toBe(false);
    expect(atTime(NOW, 7, 15)).toBe(new Date(2026, 11, 23, 7, 15, 0, 0).getTime());
  });

  it('builds the quick reminder times', () => {
    expect(todayAt7pm(NOW)).toBe(new Date(2026, 11, 23, 19, 0, 0, 0).getTime());
    expect(tomorrowAt9am(NOW)).toBe(new Date(2026, 11, 24, 9, 0, 0, 0).getTime());
  });

  it('formats friendly date labels', () => {
    expect(formatDateLabel(atTime(NOW, 23, 59), NOW)).toBe('Today');
    expect(formatDateLabel(tomorrowAt9am(NOW), NOW)).toBe('Tomorrow');
    expect(formatDateLabel(addDays(NOW, -1), NOW)).toBe('Yesterday');
    expect(formatDateLabel(addDays(NOW, 3), NOW)).toMatch(/^Sat, Dec 26$/);
    expect(formatDateLabel(new Date(2027, 0, 5, 9).getTime(), NOW)).toMatch(/2027/);
  });

  it('formats times and due labels in the sentence style', () => {
    const sevenPm = todayAt7pm(NOW);
    expect(formatTime(sevenPm)).toMatch(/7:00\s?PM/);
    expect(formatDueLabel(sevenPm, NOW)).toMatch(/^Today • 7:00\s?PM$/);
    expect(formatDueInSentence(sevenPm, NOW)).toMatch(/^today at 7:00\s?PM$/);
    expect(formatDueInSentence(tomorrowAt9am(NOW), NOW)).toMatch(/^tomorrow at 9:00\s?AM$/);
    expect(formatDueInSentence(addDays(NOW, 3), NOW)).toMatch(/^Sat, Dec 26 at 6:30\s?PM$/);
  });

  it('round-trips date and time input values', () => {
    const ts = new Date(2026, 11, 24, 9, 5, 0, 0).getTime();
    expect(toDateInputValue(ts)).toBe('2026-12-24');
    expect(toTimeInputValue(ts)).toBe('09:05');
    expect(fromDateTimeInputs('2026-12-24', '09:05')).toBe(ts);
  });

  it('rejects invalid or non-existent date/time input combinations', () => {
    expect(fromDateTimeInputs('', '09:00')).toBeNull();
    expect(fromDateTimeInputs('2026-12-24', '')).toBeNull();
    expect(fromDateTimeInputs('2026-13-01', '09:00')).toBeNull();
    expect(fromDateTimeInputs('2026-02-30', '09:00')).toBeNull();
    expect(fromDateTimeInputs('2026-12-24', '24:00')).toBeNull();
    expect(fromDateTimeInputs('2026-12-24', '09:60')).toBeNull();
    expect(fromDateTimeInputs('2026-12-24', '9:00')).toBeNull();
    expect(fromDateTimeInputs('24-12-2026', '09:00')).toBeNull();
  });
});
