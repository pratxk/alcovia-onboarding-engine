import { describe, expect, it } from "vitest";
import {
  isWithinQuietWindow,
  istToEpoch,
  nextAllowedSendTime,
} from "@/lib/time";

// IST = UTC+5:30. istToEpoch builds instants from IST wall-clock times.
describe("quiet hours (8 AM - 8 PM IST)", () => {
  it("allows sends inside the window", () => {
    expect(isWithinQuietWindow(istToEpoch(2026, 12, 15, 8, 0), 8, 20)).toBe(true);
    expect(isWithinQuietWindow(istToEpoch(2026, 12, 15, 19, 59), 8, 20)).toBe(true);
  });

  it("blocks sends at night", () => {
    expect(isWithinQuietWindow(istToEpoch(2026, 12, 15, 20, 0), 8, 20)).toBe(false);
    expect(isWithinQuietWindow(istToEpoch(2026, 12, 15, 22, 0), 8, 20)).toBe(false);
    expect(isWithinQuietWindow(istToEpoch(2026, 12, 15, 3, 0), 8, 20)).toBe(false);
    expect(isWithinQuietWindow(istToEpoch(2026, 12, 15, 7, 59), 8, 20)).toBe(false);
  });

  it("defers a 10 PM reminder to 8 AM next day (brief example)", () => {
    const due = istToEpoch(2026, 12, 15, 22, 0);
    expect(nextAllowedSendTime(due, 8, 20)).toBe(istToEpoch(2026, 12, 16, 8, 0));
  });

  it("defers a 3 AM reminder to 8 AM same day", () => {
    const due = istToEpoch(2026, 12, 15, 3, 0);
    expect(nextAllowedSendTime(due, 8, 20)).toBe(istToEpoch(2026, 12, 15, 8, 0));
  });

  it("leaves an in-window time untouched", () => {
    const due = istToEpoch(2026, 12, 15, 14, 30);
    expect(nextAllowedSendTime(due, 8, 20)).toBe(due);
  });

  it("handles month boundaries", () => {
    const due = istToEpoch(2026, 12, 31, 23, 0);
    expect(nextAllowedSendTime(due, 8, 20)).toBe(istToEpoch(2027, 1, 1, 8, 0));
  });

  it("is correct regardless of server timezone", () => {
    // 2026-12-15T16:30:00Z is 22:00 IST - night in India, afternoon in UTC.
    const epoch = Date.UTC(2026, 11, 15, 16, 30);
    expect(isWithinQuietWindow(epoch, 8, 20)).toBe(false);
    expect(nextAllowedSendTime(epoch, 8, 20)).toBe(istToEpoch(2026, 12, 16, 8, 0));
  });
});
