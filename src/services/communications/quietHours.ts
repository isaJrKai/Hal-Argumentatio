import type { Pool } from 'pg';
import type { CommunicationChannel } from './channels';

export interface QuietHoursSettings {
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  allowSundaySends: boolean;
}

export interface QuietHoursDecision {
  allowed: boolean;
  nextOpenAt?: Date;
  reason?: 'quiet_hours' | 'sunday_blocked' | 'settings_unavailable';
}

const WEEKDAYS: Record<string, number> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
};

function parseClock(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value || '');
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function localParts(date: Date, timezone: string): { weekday: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const read = (type: string) => parts.find(part => part.type === type)?.value || '';
  return {
    weekday: WEEKDAYS[read('weekday')] ?? -1,
    minute: Number(read('hour')) * 60 + Number(read('minute')),
  };
}

function blockedAt(date: Date, settings: QuietHoursSettings, start: number, end: number): QuietHoursDecision | null {
  const local = localParts(date, settings.timezone);
  if (local.weekday === 0 && !settings.allowSundaySends) {
    return { allowed: false, reason: 'sunday_blocked' };
  }
  const inQuiet = start === end
    ? false
    : start < end
      ? local.minute >= start && local.minute < end
      : local.minute >= start || local.minute < end;
  return inQuiet ? { allowed: false, reason: 'quiet_hours' } : null;
}

export function evaluateQuietHours(
  now: Date,
  _channel: CommunicationChannel,
  settings: QuietHoursSettings
): QuietHoursDecision {
  const start = parseClock(settings.quietHoursStart);
  const end = parseClock(settings.quietHoursEnd);
  if (start === null || end === null) {
    return { allowed: false, nextOpenAt: new Date(now.getTime() + 5 * 60_000), reason: 'settings_unavailable' };
  }
  try {
    const blocked = blockedAt(now, settings, start, end);
    if (!blocked) return { allowed: true };

    // Scan real instants rather than manufacturing a local timestamp. This
    // naturally handles daylight-saving gaps and repeated local clock times.
    for (let minute = 1; minute <= 8 * 24 * 60; minute++) {
      const candidate = new Date(now.getTime() + minute * 60_000);
      if (!blockedAt(candidate, settings, start, end)) {
        return { allowed: false, nextOpenAt: candidate, reason: blocked.reason };
      }
    }
    return { allowed: false, nextOpenAt: new Date(now.getTime() + 8 * 24 * 60 * 60_000), reason: blocked.reason };
  } catch {
    return { allowed: false, nextOpenAt: new Date(now.getTime() + 5 * 60_000), reason: 'settings_unavailable' };
  }
}

export async function getContractorQuietHoursDecision(
  db: Pick<Pool, 'query'>,
  contractorId: string,
  channel: CommunicationChannel,
  now = new Date()
): Promise<QuietHoursDecision> {
  const result = await db.query(
    `SELECT timezone, quiet_hours_start, quiet_hours_end, allow_sunday_sends
     FROM contractors WHERE id = $1 LIMIT 1`,
    [contractorId]
  );
  const row = result.rows[0];
  if (!row) {
    return { allowed: false, nextOpenAt: new Date(now.getTime() + 5 * 60_000), reason: 'settings_unavailable' };
  }
  return evaluateQuietHours(now, channel, {
    timezone: row.timezone || 'UTC',
    quietHoursStart: String(row.quiet_hours_start || '20:00').slice(0, 5),
    quietHoursEnd: String(row.quiet_hours_end || '08:00').slice(0, 5),
    allowSundaySends: row.allow_sunday_sends === true,
  });
}
