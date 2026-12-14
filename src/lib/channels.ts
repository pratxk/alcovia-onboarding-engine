import type { Channel } from "./types";

// Channel adapters. In production these call WhatsApp Business API /
// Twilio / SES. Here they are mocks (brief allows mocked channels), but
// they fail the way real channels fail, so retry + fallback + surfacing
// in the admin panel are genuinely exercised:
//
// - Invalid phone number (not 10 digits)  -> permanent failure, no retry
//   will help; falls back to email, lands in "needs attention".
// - Numbers ending in 0000 have no WhatsApp -> WhatsApp fails, SMS works.
//   (Seed data includes one such parent to demo channel fallback.)
// - Malformed email -> permanent failure.

export interface SendResult {
  ok: boolean;
  error?: string;
  permanent?: boolean; // true = retrying the same channel is pointless
}

export function isValidIndianMobile(phone: string): boolean {
  const digits = phone.replace(/\D/g, "").replace(/^91/, "");
  return /^[6-9]\d{9}$/.test(digits);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function sendOnChannel(
  channel: Channel,
  to: string,
  _body: string,
  attempt = 1,
): SendResult {
  if (channel === "email") {
    if (!isValidEmail(to)) {
      return { ok: false, error: "Invalid email address (bounced)", permanent: true };
    }
    return { ok: true };
  }

  // whatsapp / sms go to phone numbers
  if (!isValidIndianMobile(to)) {
    return { ok: false, error: "Invalid mobile number", permanent: true };
  }
  const digits = to.replace(/\D/g, "");
  if (channel === "whatsapp" && digits.endsWith("0000")) {
    return {
      ok: false,
      error: "Number not on WhatsApp",
      permanent: true,
    };
  }
  // Transient provider failure on first attempt (demo): retry succeeds.
  if (digits.endsWith("7777") && attempt === 1) {
    return { ok: false, error: "Provider timeout (transient)", permanent: false };
  }
  return { ok: true };
}
