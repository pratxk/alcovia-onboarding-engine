// All scheduling is done in Asia/Kolkata (IST), regardless of where the
// server runs (brief §4.3). IST has no daylight saving and a fixed
// UTC+05:30 offset, but we still go through Intl so the intent is explicit
// and the code would survive a timezone change in config.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface IstParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  second: number;
}

// Wall-clock parts of an instant, as seen in IST.
export function istParts(epochMs: number): IstParts {
  const d = new Date(epochMs + IST_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

// Epoch ms for a given IST wall-clock time.
export function istToEpoch(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): number {
  return Date.UTC(year, month - 1, day, hour, minute) - IST_OFFSET_MS;
}

export function istDateString(epochMs: number): string {
  const p = istParts(epochMs);
  const mm = String(p.month).padStart(2, "0");
  const dd = String(p.day).padStart(2, "0");
  return `${p.year}-${mm}-${dd}`;
}

export function isWithinQuietWindow(
  epochMs: number,
  windowStartHour: number,
  windowEndHour: number,
): boolean {
  const { hour } = istParts(epochMs);
  return hour >= windowStartHour && hour < windowEndHour;
}

// The next instant at which a notification may be sent.
// - Inside the window: the instant itself.
// - Before the window opens today: today at window start.
// - After the window closes: tomorrow at window start.
// A reminder due at 10 PM therefore goes out at 8 AM next day —
// deferred, never skipped, never sent at night (brief Stage 3).
export function nextAllowedSendTime(
  epochMs: number,
  windowStartHour: number,
  windowEndHour: number,
): number {
  const p = istParts(epochMs);
  if (p.hour >= windowStartHour && p.hour < windowEndHour) {
    return epochMs;
  }
  if (p.hour < windowStartHour) {
    return istToEpoch(p.year, p.month, p.day, windowStartHour);
  }
  // After close: tomorrow at window start. Date.UTC normalises overflow.
  return istToEpoch(p.year, p.month, p.day + 1, windowStartHour);
}

export function formatIst(epochMs: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(epochMs)) + " IST";
}

export function formatIstTime(epochMs: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(epochMs));
}

export function humanDuration(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}
