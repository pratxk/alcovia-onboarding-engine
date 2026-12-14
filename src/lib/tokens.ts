import { createHmac, timingSafeEqual } from "crypto";

// Secure parent onboarding links (brief §4.4): unique per student,
// expiring, and scoped to exactly one student - a token can never be
// used to read or write another student's data.
//
// Token = base64url(payload) + "." + base64url(HMAC-SHA256(payload))
// Payload carries only the student id and expiry; no personal data.

const SECRET =
  process.env.ONBOARDING_TOKEN_SECRET || "alcovia-demo-secret-change-in-prod";

interface TokenPayload {
  studentId: string;
  expiresAt: number;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function sign(payloadPart: string): string {
  return createHmac("sha256", SECRET).update(payloadPart).digest("base64url");
}

export function createOnboardingToken(
  studentId: string,
  issuedAt: number,
  expiryHours: number,
): string {
  const payload: TokenPayload = {
    studentId,
    expiresAt: issuedAt + expiryHours * 60 * 60 * 1000,
  };
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  return `${payloadPart}.${sign(payloadPart)}`;
}

export type TokenResult =
  | { ok: true; studentId: string; expiresAt: number }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" };

export function verifyOnboardingToken(
  token: string,
  now: number,
): TokenResult {
  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, reason: "malformed" };
  const [payloadPart, signature] = parts;

  const expected = sign(payloadPart);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return { ok: false, reason: "bad_signature" };
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!payload.studentId || typeof payload.expiresAt !== "number") {
    return { ok: false, reason: "malformed" };
  }
  if (now > payload.expiresAt) return { ok: false, reason: "expired" };
  return { ok: true, studentId: payload.studentId, expiresAt: payload.expiresAt };
}
