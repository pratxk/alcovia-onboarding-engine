# Alcovia — Zero-Touch Student Onboarding & Engagement Engine

Founding Engineer take-home. Stages 1–4 end to end, a working slice of
Stage 5, a minimal admin panel, and a working Stage 6 example
(study-log nudges + missed-session + inactivity escalation).

**Hosted demo:** https://alcovia-onboarding-engine.vercel.app.
**Run locally:** `npm install && npm run dev` → http://localhost:3000
**Tests:** `npm test` (29 tests: idempotency, quiet hours, tokens, branching, fallback, escalation)

## How it works

One Next.js app: admin UI, parent form, student-app simulation, and the
engine (`src/lib/engine.ts`). The scheduler is a pure `tick(state, now)`
function — cron calls it every minute in production; the demo's
fast-forward buttons advance a simulated clock and tick. All scheduling
state (`nextReminderAt`, attempts, retry times) lives in the store, never
in timers, so a restart loses nothing and duplicates nothing.

- **Idempotency:** payment/trial events carry a unique key; replaying one
  returns the existing student. Every logical message has a dedupe key;
  the outbox refuses a second copy.
- **Nothing fails silently:** sends walk the configured channel order
  (WhatsApp → SMS → email), retry transient failures with backoff, fall
  back on permanent ones, and unresolved failures sit in "needs attention".
- **Quiet hours:** all time math in Asia/Kolkata regardless of server TZ.
  A reminder due 10 PM IST is deferred to 8 AM — never skipped, never at night.
- **Secure links:** HMAC-signed, expiring, scoped to one student.
- **Stage 5:** rule-based decision model, editable in admin. A question is
  shown only when all its conditions hold, so contradictory questions are
  impossible by construction. LLM belongs downstream (classify free-text
  goal, draft mentor brief), never gating eligibility.
- **Escalation:** 6 reminders (~2 days at 4-hourly inside the window), then
  automation stops and the CRO gets full context for a human call.

## Assumptions

- First onboarding link sends immediately even at night (parent just paid
  and is expecting it); quiet hours govern follow-ups and nudges.
- "Installed/first login" = app pings our API on first launch; stage
  completes on first authenticated login (deep-link token or phone login).
- Payments/channels mocked per brief; every would-be message is in the
  outbox. Demo numbers ending `0000` have no WhatsApp, `7777` fail once
  transiently — to exercise fallback and retry.
- Demo store is in-memory and seeded on boot; locally `DATA_FILE=data/state.json`
  persists across restarts. Production: Postgres with unique constraints on
  `processed_triggers(key)` and `notifications(dedupe_key)`, same engine.
