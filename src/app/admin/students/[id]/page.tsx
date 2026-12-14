"use client";

import Link from "next/link";
import { use, useState } from "react";
import {
  postAction,
  useAppState,
  Avatar,
  ChannelChip,
  EmptyState,
  Loading,
  StageChip,
  StatusChip,
} from "@/components/shared";
import { formatIst, humanDuration } from "@/lib/time";

export default function StudentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state, reload } = useAppState();
  const [copied, setCopied] = useState(false);

  if (!state) return <Loading label="Loading student…" />;
  const student = state.students.find((s) => s.id === id);
  if (!student) {
    return (
      <div className="card">
        <EmptyState>
          Student not found. <Link href="/admin">Back to pipeline</Link>
        </EmptyState>
      </div>
    );
  }

  const cro = state.cros.find((c) => c.id === student.croId);
  const notifications = state.notifications.filter((n) => n.studentId === id);
  const events = state.events.filter((e) => e.studentId === id);
  // The real link is inside the sent message; surface it for the demo.
  const linkMessage = notifications.find(
    (n) => n.kind === "parent_onboarding_link" && n.status === "delivered",
  );
  const linkMatch = linkMessage?.body.match(/https?:\/\/\S+|\/onboard\/\S+/);
  const parentLink = linkMatch ? linkMatch[0] : null;

  async function act(type: string) {
    await postAction({ type, studentId: id });
    await reload();
  }

  return (
    <>
      <p style={{ marginTop: 0 }}>
        <Link href="/admin">← Pipeline</Link>
      </p>

      <div className="card" style={{ marginBottom: "1rem" }}>
        <div className="row" style={{ gap: "1rem" }}>
          <Avatar name={student.studentName} large />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1 style={{ fontSize: "1.8rem", marginBottom: "0.25rem" }}>
              {student.studentName}
            </h1>
            <div className="row" style={{ gap: "0.45rem" }}>
              <StageChip stage={student.stage} />
              {student.paused && <span className="chip warn">automation paused</span>}
              {student.escalatedAt && (
                <span className="chip bad">
                  escalated {formatIst(student.escalatedAt)}
                </span>
              )}
            </div>
          </div>
          <div className="cell-sub" style={{ textAlign: "right" }}>
            In stage <b>{humanDuration(state.now - student.stageEnteredAt)}</b>
            <br />
            via {student.source} · <span className="mono">{student.triggerKey}</span>
            <br />
            CRO {cro?.name}
          </div>
        </div>
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h3>Family &amp; progress</h3>
          <dl className="dl">
            <dt>Parent</dt>
            <dd>
              {student.parentName}
              <br />
              <span className="cell-sub">
                {student.parentPhone} · {student.parentEmail}
              </span>
            </dd>
            <dt>Student phone</dt>
            <dd>{student.studentPhone ?? "Not given yet"}</dd>
            <dt>Reminders</dt>
            <dd>
              {student.remindersSentInStage} of{" "}
              {state.config.maxRemindersBeforeEscalation} before escalation
            </dd>
            <dt>Next reminder</dt>
            <dd>
              {student.nextReminderAt
                ? formatIst(student.nextReminderAt)
                : "None scheduled"}
            </dd>
            {student.formData && (
              <>
                <dt>Parent form</dt>
                <dd>
                  {student.formData.school}, grade {student.formData.grade},{" "}
                  {student.formData.city}
                  <br />
                  <span className="cell-sub">Goals: {student.formData.goals}</span>
                </dd>
              </>
            )}
            {Object.keys(student.answers).length > 0 && (
              <>
                <dt>Onboarding answers</dt>
                <dd>
                  {Object.entries(student.answers)
                    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
                    .join(" · ")}
                </dd>
              </>
            )}
          </dl>

          <h3>Demo links</h3>
          <div className="row">
            {parentLink && student.stage === "awaiting_parent_form" && (
              <a
                className="btn"
                href={parentLink.startsWith("http") ? new URL(parentLink).pathname : parentLink}
                target="_blank"
              >
                Open parent onboarding form
              </a>
            )}
            <Link className="btn ghost" href={`/student/${student.id}`}>
              Open student app view
            </Link>
            {parentLink && (
              <button
                className="ghost small"
                onClick={() => {
                  navigator.clipboard.writeText(parentLink);
                  setCopied(true);
                }}
              >
                {copied ? "Copied ✓" : "Copy parent link"}
              </button>
            )}
          </div>

          <h3>Admin overrides</h3>
          <div className="row">
            {student.paused ? (
              <button onClick={() => act("resume")}>Resume automation</button>
            ) : (
              <button className="ghost" onClick={() => act("pause")}>
                Pause automation
              </button>
            )}
            <button className="ghost" onClick={() => act("resend")}>
              Resend current step
            </button>
            {student.stage === "active" && (
              <button className="ghost" onClick={() => act("missed_session")}>
                Simulate missed mentor session
              </button>
            )}
          </div>
          <p className="hint">
            Pausing stops reminders without losing state; resending issues a
            fresh secure link for the current step.
          </p>
        </div>

        <div className="card">
          <h3>Timeline</h3>
          {events.length === 0 ? (
            <EmptyState>No events yet.</EmptyState>
          ) : (
            <ul className="timeline">
              {events.map((e) => (
                <li key={e.id}>
                  <div>{e.detail}</div>
                  <div className="when">
                    {formatIst(e.at)} ·{" "}
                    <span className="etype">{e.type.replaceAll("_", " ")}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <h2>Notification history</h2>
      <div className="card">
        {notifications.length === 0 ? (
          <EmptyState>No messages sent for this student yet.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Message</th>
                  <th>To</th>
                  <th>Channel</th>
                  <th>Status</th>
                  <th>Body</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id}>
                    <td className="nowrap">{formatIst(n.createdAt)}</td>
                    <td style={{ textTransform: "capitalize" }}>
                      {n.kind.replaceAll("_", " ")}
                    </td>
                    <td>
                      {n.recipientLabel}
                      <br />
                      <span className="cell-sub">{n.to}</span>
                    </td>
                    <td>
                      <ChannelChip channel={n.channel} />
                      {n.fallbackFrom && (
                        <div style={{ marginTop: "0.3rem" }}>
                          <span className="chip warn">
                            fallback from {n.fallbackFrom}
                          </span>
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusChip status={n.status} />
                      {n.attempts > 1 && (
                        <div className="cell-sub">{n.attempts} attempts</div>
                      )}
                      {n.error && <div className="cell-sub">{n.error}</div>}
                    </td>
                    <td className="msg-body">{n.body}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
