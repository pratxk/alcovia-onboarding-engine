"use client";

import Link from "next/link";
import { useAppState, STAGE_LABELS, STAGE_KEYS } from "@/components/shared";

const STAGE_NOTES: Record<string, string> = {
  awaiting_parent_form: "Secure link sent, reminders running",
  awaiting_app_install: "Form done, app link out",
  in_app_onboarding: "Answering adaptive questions",
  active: "Onboarded, engagement monitored",
};

export default function Home() {
  const { state } = useAppState();
  const counts = (stage: string) =>
    state?.students.filter((s) => s.stage === stage).length ?? 0;
  const attentionCount = state?.attention.length ?? 0;

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Alcovia · Operations</p>
        <h1>From “paid” to “actively learning” — with no manual chasing.</h1>
        <p className="lede">
          Payments and trials trigger onboarding idempotently, parents get a
          secure expiring link, reminders respect IST quiet hours, failures
          retry and fall back across channels, and this panel is the single
          place to configure, watch and step in.
        </p>
        <div className="hero-actions">
          <Link className="btn accent" href="/admin">
            Open the pipeline
          </Link>
          <Link
            className="btn ghost"
            href="/admin/outbox"
            style={{ background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,0.45)" }}
          >
            View message outbox
          </Link>
        </div>
      </section>

      <div className="grid cols-4" style={{ margin: "1.2rem 0" }}>
        {Object.entries(STAGE_LABELS).map(([stage, label]) => (
          <div className="card stat" key={stage}>
            <div className="stat-top">
              <span className={`dot ${STAGE_KEYS[stage]}`} />
              {label}
            </div>
            <div className="stat-num">{counts(stage)}</div>
            <div className="stat-note">{STAGE_NOTES[stage]}</div>
          </div>
        ))}
      </div>

      {attentionCount > 0 && (
        <div className="notice warn" style={{ marginTop: 0 }}>
          <b>{attentionCount} student{attentionCount === 1 ? "" : "s"} need a human</b>{" "}
          — failed sends, escalations or stuck stages are waiting in{" "}
          <Link href="/admin">needs attention</Link>.
        </div>
      )}

      <div className="grid cols-2">
        <div className="card">
          <h3>Try the 3-minute demo</h3>
          <ol className="steps">
            <li>
              Open the <Link href="/admin">pipeline</Link> and click{" "}
              <b>Simulate payment webhook</b>. Click it again with the same
              payment ID — the duplicate is ignored, onboarding never starts twice.
            </li>
            <li>
              Open the new student, follow the parent onboarding link and submit
              the form. The app download link goes out immediately — check the{" "}
              <Link href="/admin/outbox">outbox</Link>.
            </li>
            <li>
              Use the <b>demo clock</b> (top right) in +4h steps to watch
              reminders fire. Push time past 8 PM IST and the next reminder
              defers to 8 AM — never sent at night, never skipped.
            </li>
            <li>
              Open the student app view, install and log in, then answer the
              adaptive questions. Say “no” to exam prep and exam questions
              never appear.
            </li>
            <li>
              Keep fast-forwarding: after 6 reminders the student escalates to
              the CRO and automation stops nagging.
            </li>
          </ol>
        </div>
        <div className="card">
          <h3>Seeded students worth a look</h3>
          <ul className="steps" style={{ listStyle: "none" }}>
            <li>
              <b>Diya Patel</b> — parent not on WhatsApp; the link fell back to
              SMS automatically.
            </li>
            <li>
              <b>Kabir Singh</b> — escalated to the CRO after 6 reminders.
            </li>
            <li>
              <b>Arjun Mehta</b> — invalid parent number; failures surfaced in
              needs-attention, email fallback delivered.
            </li>
            <li>
              <b>Myra Khan</b> — active student who missed her study log and was
              nudged; fast-forward to see the parent nudge, then CRO escalation.
            </li>
            <li>
              <Link href="/admin/config">Config</Link> — reminder interval, quiet
              hours, escalation cap and templates, all editable with no deploy.
            </li>
            <li>
              <Link href="/admin/questions">Question tree</Link> — branching rules
              editable as validated JSON.
            </li>
          </ul>
        </div>
      </div>

      <p className="sub" style={{ marginTop: "1.2rem" }}>
        Demo data is seeded so the system is alive on first load; reset it any
        time from the pipeline page. Channels (WhatsApp / SMS / email) and
        payments are mocked per the brief — every message that would have been
        sent is in the outbox with channel, status and errors.
      </p>
    </>
  );
}
