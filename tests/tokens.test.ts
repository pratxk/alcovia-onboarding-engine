import { describe, expect, it } from "vitest";
import { createOnboardingToken, verifyOnboardingToken } from "@/lib/tokens";

const HOUR = 60 * 60 * 1000;
const t0 = Date.UTC(2026, 11, 15, 4, 0);

describe("onboarding tokens", () => {
  it("round-trips for the right student", () => {
    const token = createOnboardingToken("stu_1", t0, 72);
    const result = verifyOnboardingToken(token, t0 + HOUR);
    expect(result).toEqual({ ok: true, studentId: "stu_1", expiresAt: t0 + 72 * HOUR });
  });

  it("expires", () => {
    const token = createOnboardingToken("stu_1", t0, 72);
    expect(verifyOnboardingToken(token, t0 + 73 * HOUR)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("rejects a tampered payload (cannot switch student)", () => {
    const token = createOnboardingToken("stu_1", t0, 72);
    const [, signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ studentId: "stu_2", expiresAt: t0 + 999 * HOUR }),
    ).toString("base64url");
    expect(verifyOnboardingToken(`${forgedPayload}.${signature}`, t0)).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("rejects garbage", () => {
    expect(verifyOnboardingToken("not-a-token", t0).ok).toBe(false);
    expect(verifyOnboardingToken("", t0).ok).toBe(false);
  });
});
