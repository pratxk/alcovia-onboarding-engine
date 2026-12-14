# Loom script — Alcovia Founding Engineer take-home (10–15 min)

Record in two parts as the brief asks: demo first, then reasoning.
Keep the hosted demo open, admin pipeline on screen. Speak plainly;
decision first, then the example (micro1 feedback: conciseness + metrics).

---

## Part 1 — Demo (~6 min)

**0:00 — The problem in one line.**
"Alcovia loses students between 'paid' and 'actively using the app' because
that journey runs on manual chasing. I built the engine that runs it end to
end: payment or trial in, onboarded student out, admin panel as the single
place to configure, watch and step in."

**0:30 — Pipeline tour.**
Show the admin pipeline: four stages, seeded students in each, stuck-time
on every card. Point at needs-attention: Kabir escalated, Arjun's invalid
number. "An ops person can run this without asking an engineer."

**1:15 — Stage 1–2: trigger + idempotency.**
Simulate payment for a new student. Link goes to parent, CRO notified —
show both in the outbox. Click simulate again with the same payment ID:
"Duplicate webhook — ignored. The payment ID is the idempotency key;
replaying it returns the existing student and sends nothing twice. Trial
grants behave identically."

**2:15 — Stage 3: reminders + quiet hours (the required demo).**
Fast-forward +4h: reminder 1 to parent and CRO. Fast-forward until past
8 PM IST: "This reminder falls due at 10 PM. Watch — it does not send, and
it is not skipped. It's deferred to 8 AM tomorrow." Fast-forward to 8 AM:
reminder fires. "All scheduling is IST regardless of where the server runs."

**3:30 — Channel fallback.**
Open Diya Patel: "Her parent's number isn't on WhatsApp. The send failed,
fell back to SMS automatically, and both attempts are in the history.
Nothing fails silently — Arjun's invalid number fell through to email and
sits in needs-attention with the error."

**4:15 — Stage 4: form → app install.**
Open the parent link (secure, expiring, one student only — tamper with the
URL briefly to show rejection). Submit the form: app download link goes to
parent and student immediately, no polling. Open student app view: install,
log in — "first login is the completion signal; install reminders stop."

**5:15 — Stage 5: adaptive questions.**
Answer: grade 8, exam prep **no**, interests Business. "Notice what never
appears: exam questions. The decision model only shows a question when all
its conditions hold, so contradictory content is impossible by
construction — not filtered after the fact." Finish onboarding → Active.

**6:00 — Stage 6 + escalation.**
Show Myra (missed study log, student nudged). Fast-forward a day: parent
nudged; another day: CRO escalation. Then Kabir: "Six reminders over two
days, then automation stops and the CRO gets full context. Nagging beyond
that burns goodwill with exactly the parents we want to keep."

## Part 2 — Reasoning (~5 min)

**7:00 — Architecture.**
"One Next.js app; the engine is a pure tick function over stored state.
Every scheduling fact — next reminder time, attempts, retry times — lives
in the store, not in timers. That's what makes it restart-safe: kill the
server mid-flow, restart, the next tick picks up exactly where it left
off. Production swap is Postgres with two unique constraints — trigger
key and message dedupe key — plus a per-minute cron. Same engine."

**8:15 — Duplicates and silent failures.**
"Two idempotency layers: events and messages. Retries use backoff,
permanent failures fall back across channels, and anything unresolved
stays visible in needs-attention with the error. The stage in the panel is
derived from the same event log, so it can't disagree with reality."

**9:15 — Decision model and AI use.**
"Rules decide eligibility — small set, ops-editable without a deploy,
absolute no-contradiction guarantee. An LLM would earn its place
downstream: classifying the free-text goal, drafting the mentor brief,
suggesting new questions for human approval. Never gating what a student
sees — that's where hallucination costs trust."

**10:15 — What I left out of v1, and why.**
"Real WhatsApp/SMS/payment integrations — mocked behind adapters, per the
brief. Per-parent quiet hours and language preferences. A visual question
tree editor — JSON with validation is enough for ops today. Each is a
config or adapter change, not a redesign."

**11:00 — Metrics that tell us it's working.**
"Paid-to-first-login conversion and median time; form completion rate by
reminder number — if reminder 5 never converts, the cap should drop;
escalation rate and CRO resolution time; message failure rate by channel;
day-7 study-log adherence. If conversion rises and CRO touches per student
fall, the engine is doing its job."

**11:45 — Close.**
"Judgment over volume: sensible defaults, smart escalation, clear v1 cuts.
Happy to go deeper — including the live change — in the follow-up."

---

### Recording checklist
- [ ] Reset demo data first (admin → Reset demo data) so seed state is clean
- [ ] Note the simulated clock time; plan fast-forwards so one reminder
      visibly defers past 8 PM IST to 8 AM
- [ ] Browser zoom ~110%, notifications off, one tab per view
- [ ] Target 12 minutes; hard cap 15
