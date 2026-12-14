"use client";

import Link from "next/link";
import { useState } from "react";
import {
  postAction,
  useAppState,
  STAGE_LABELS,
  STAGE_KEYS,
  Avatar,
  EmptyState,
  Loading,
} from "@/components/shared";
import { formatIst, humanDuration } from "@/lib/time";
import type { Student } from "@/lib/types";

const STAGES = Object.keys(STAGE_LABELS);
const STUCK_AFTER_MS = 48 * 60 * 60 * 1000;

export default function AdminPage() {
  const { state, reload } = useAppState();
  const [form, setForm] = useState({
    studentName: "New Student",
    parentName: "Mrs. New",
    parentPhone: "9812345670",
    parentEmail: "new.family@example.com",
  });
  const [paymentId, setPaymentId] = useState(() => `pay_${Math.random().toString(36).slice(2, 9)}`);
  const [grantId, setGrantId] = useState(() => `trial_${Math.random().toString(36).slice(2, 9)}`);
  const [message, setMessage] = useState<string | null>(null);

  if (!state) return <Loading label="Loading pipeline…" />;

  async function simulatePayment() {
    const result = await postAction({ type: "payment_webhook", paymentId, ...form });
    setMessage(
      result.duplicate
        ? `Duplicate webhook ${paymentId} ignored — onboarding was NOT started twice.`
        : `Payment ${paymentId} received. Onboarding started, link sent to parent, CRO notified.`,
    );
    await reload();
  }

  async function grantTrial() {
    const result = await postAction({ type: "grant_trial", grantId, ...form });
    setMessage(
      result.duplicate
        ? `Trial ${grantId} was already granted — double-click ignored.`
        : `Trial granted (${grantId}). Same flow as payment from here on.`,
    );
    await reload();
  }

  function croName(id: string) {
    return state!.cros.find((c) => c.id === id)?.name ?? id;
  }

  function studentCard(student: Student) {
    const stuckMs = state!.now - student.stageEnteredAt;
    const flags = [
      student.escalatedAt ? "escalated" : "",
      !student.escalatedAt && stuckMs > STUCK_AFTER_MS && student.stage !== "active"
        ? "stuck"
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <div className={`student-card ${flags}`} key={student.id}>
        <div className="who">
          <Avatar name={student.studentName} />
          <div>
            <div className="name">
              <Link href={`/admin/students/${student.id}`}>{student.studentName}</Link>
            </div>
            <div className="cell-sub">
              {student.parentName} · {student.parentPhone}
            </div>
          </div>
        </div>
        <div className="meta">
          CRO {croName(student.croId)} · via {student.source}
          <br />
          In stage <b>{humanDuration(stuckMs)}</b>
          {student.nextReminderAt && !student.escalatedAt && (
            <> · next reminder {formatIst(student.nextReminderAt)}</>
          )}
        </div>
        {(student.paused || student.escalatedAt || student.remindersSentInStage > 0) && (
          <div className="flags">
            {student.paused && <span className="chip warn">paused</span>}
            {student.escalatedAt && <span className="chip bad">escalated to CRO</span>}
            {student.remindersSentInStage > 0 && (
              <span className="chip">{student.remindersSentInStage} reminders sent</span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <p className="eyebrow">Admin</p>
        <h1>Onboarding pipeline</h1>
        <p className="sub">
          Every student, their stage, and how long they have been there.
          Simulated time is <b>{formatIst(state.now)}</b> — fast-forward from
          the demo clock to watch automation run.
        </p>
      </div>

      {message && <div className="notice ok">{message}</div>}

      <div className="grid cols-2">
        <div className="card">
          <h3>Stage 1 trigger — simulate payment / grant trial</h3>
          <div className="field-grid">
            <div>
              <label htmlFor="studentName">Student name</label>
              <input
                id="studentName"
                value={form.studentName}
                onChange={(e) => setForm({ ...form, studentName: e.target.value })}
              />
              <label htmlFor="parentName">Parent name</label>
              <input
                id="parentName"
                value={form.parentName}
                onChange={(e) => setForm({ ...form, parentName: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="parentPhone">Parent phone (WhatsApp / SMS)</label>
              <input
                id="parentPhone"
                value={form.parentPhone}
                onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
              />
              <label htmlFor="parentEmail">Parent email</label>
              <input
                id="parentEmail"
                value={form.parentEmail}
                onChange={(e) => setForm({ ...form, parentEmail: e.target.value })}
              />
            </div>
          </div>
          <label htmlFor="paymentId">
            Payment ID <span className="sub">(idempotency key — reuse it to simulate a duplicate webhook)</span>
          </label>
          <div className="row">
            <input
              id="paymentId"
              className="mono"
              style={{ flex: 1 }}
              value={paymentId}
              onChange={(e) => setPaymentId(e.target.value)}
            />
            <button
              className="ghost small"
              onClick={() => setPaymentId(`pay_${Math.random().toString(36).slice(2, 9)}`)}
            >
              New ID
            </button>
          </div>
          <div className="row" style={{ marginTop: "1rem" }}>
            <button onClick={simulatePayment}>Simulate payment webhook</button>
            <button className="ghost" onClick={grantTrial}>Grant trial</button>
            <button
              className="ghost small"
              onClick={() => setGrantId(`trial_${Math.random().toString(36).slice(2, 9)}`)}
            >
              New trial ID
            </button>
          </div>
          <p className="hint" style={{ marginTop: "0.9rem" }}>
            Demo numbers: ending in <code>0000</code> have no WhatsApp (SMS
            fallback); ending in <code>7777</code> fail once, then succeed on
            retry; an invalid number falls through to email and lands in
            needs-attention.
          </p>
        </div>

        <div className="card">
          <h3>
            Needs attention{" "}
            <span className="count-badge">{state.attention.length}</span>
          </h3>
          {state.attention.length === 0 && (
            <EmptyState>Nothing needs a human right now.</EmptyState>
          )}
          {state.attention.map((item, i) => (
            <div className="attention-item" key={i}>
              <span className="flag-icon" aria-hidden="true">!</span>
              <div>
                <Link href={`/admin/students/${item.studentId}`}>
                  <b>{item.studentName}</b>
                </Link>
                <div>{item.reason}</div>
                <div className="cell-sub">since {formatIst(item.since)}</div>
              </div>
            </div>
          ))}
          <div className="row" style={{ marginTop: "1rem" }}>
            <button
              className="ghost small"
              onClick={async () => {
                await postAction({ type: "reset_demo" });
                window.location.reload();
              }}
            >
              Reset demo data
            </button>
          </div>
        </div>
      </div>

      <h2>Pipeline by stage</h2>
      <div className="pipeline">
        {STAGES.map((stage) => {
          const students = state.students.filter((s) => s.stage === stage);
          return (
            <section className="card stage-col" key={stage}>
              <div className="stage-col-head">
                <span className={`dot ${STAGE_KEYS[stage]}`} />
                <h3>{STAGE_LABELS[stage]}</h3>
                <span className="count-badge">{students.length}</span>
              </div>
              <div className="stage-col-body">
                {students.length === 0 && (
                  <EmptyState>No students in this stage.</EmptyState>
                )}
                {students.map(studentCard)}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
