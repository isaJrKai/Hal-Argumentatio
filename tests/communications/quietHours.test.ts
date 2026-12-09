import { describe, expect, it } from 'vitest';
import { evaluateQuietHours } from '../../src/services/communications/quietHours';

const settings = {
  timezone: 'America/New_York',
  quietHoursStart: '20:00',
  quietHoursEnd: '08:00',
  allowSundaySends: false,
};

describe('timezone-aware communications quiet hours', () => {
  it('defers 03:00 local time to 08:00 that day', () => {
    const result = evaluateQuietHours(new Date('2026-01-05T08:00:00Z'), 'sms', settings);
    expect(result.allowed).toBe(false);
    expect(result.nextOpenAt?.toISOString()).toBe('2026-01-05T13:00:00.000Z');
  });

  it('defers 21:00 local time to 08:00 the next day', () => {
    const result = evaluateQuietHours(new Date('2026-01-06T02:00:00Z'), 'sms', settings);
    expect(result.allowed).toBe(false);
    expect(result.nextOpenAt?.toISOString()).toBe('2026-01-06T13:00:00.000Z');
  });

  it('blocks Sunday and defers to Monday 08:00 local time', () => {
    const result = evaluateQuietHours(new Date('2026-01-04T16:00:00Z'), 'sms', settings);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('sunday_blocked');
    expect(result.nextOpenAt?.toISOString()).toBe('2026-01-05T13:00:00.000Z');
  });

  it('allows a weekday during the open window', () => {
    const result = evaluateQuietHours(new Date('2026-01-05T15:00:00Z'), 'email', settings);
    expect(result).toEqual({ allowed: true });
  });

  it('uses real UTC instants across daylight-saving transitions', () => {
    const dstSettings = { ...settings, allowSundaySends: true };
    const result = evaluateQuietHours(new Date('2026-03-08T07:30:00Z'), 'sms', dstSettings);
    expect(result.allowed).toBe(false);
    expect(Number.isNaN(result.nextOpenAt?.getTime())).toBe(false);
  });
});
