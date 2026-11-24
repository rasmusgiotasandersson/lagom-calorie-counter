import { describe, expect, it } from 'vitest';
import { clockLabel, isLocalDay, localNoon, mealTimeForDay, stepDay, stepSwitch } from '../days';

describe('days', () => {
  it('localNoon is 12:00 of the right local date', () => {
    const d = new Date(localNoon('2026-11-27'));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 27, 12]);
  });
  it('steps but never past today', () => {
    expect(stepDay('2026-11-24', -1, '2026-11-24')).toBe('2026-11-23');
    expect(stepDay('2026-11-24', 1, '2026-11-24')).toBe('2026-11-24');
    expect(stepDay('2026-11-23', 1, '2026-11-24')).toBe('2026-11-24');
  });
  it('meal time is now today and noon otherwise', () => {
    expect(mealTimeForDay('2026-11-24', '2026-11-24', 5)).toBe(5);
    expect(mealTimeForDay('2026-11-23', '2026-11-24', 5)).toBe(localNoon('2026-11-23'));
  });
  it('steps the switch in half hours within 00:00..12:00', () => {
    expect(stepSwitch(240, 1)).toBe(270);
    expect(stepSwitch(0, -1)).toBe(0);
    expect(stepSwitch(720, 1)).toBe(720);
    expect(clockLabel(270)).toBe('04:30');
    expect(clockLabel(0)).toBe('00:00');
  });
  it('validates day strings', () => {
    expect(isLocalDay('2026-11-24')).toBe(true);
    expect(isLocalDay('yesterday')).toBe(false);
    expect(isLocalDay(undefined)).toBe(false);
  });
});
