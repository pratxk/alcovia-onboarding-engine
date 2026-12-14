"use client";

import Link from "next/link";
import { useState } from "react";
import {
  useAppState,
  ChannelChip,
  EmptyState,
  Loading,
  StatusChip,
} from "@/components/shared";
import { formatIst } from "@/lib/time";

const FILTERS = ["all", "delivered", "failed", "queued", "whatsapp", "sms", "email"];

export default function OutboxPage() {
  const { state } = useAppState();
  const [filter, setFilter] = useState("all");
  if (!state) return <Loading label="Loading outbox…" />;

  const notifications = state.notifications.filter(
    (n) => filter === "all" || n.status === filter || n.channel === filter,
  );
  const studentName = (id: string) =>
    state.students.find((s) => s.id === id)?.studentName ?? id;
  const delivered = state.notifications.filter((n) => n.status === "delivered").length;
  const failed = state.notifications.filter((n) => n.status === "failed").length;

  return (
    <>
      <div className="page-head">
        <p className="eyebrow">Admin</p>
        <h1>Message outbox</h1>
        <p className="sub">
          Every message the engine sent or tried to send. WhatsApp, SMS and
          email are mocked, so this is exactly what would have gone out — with
          delivery status and errors. Nothing fails silently: failures retry,
          fall back to the next channel, and stay visible here.
        </p>
      </div>

      <div className="row" style={{ marginBottom: "1rem", gap: "0.5rem" }}>
        <span className="chip ok">{delivered} delivered</span>
        <span className={`chip ${failed > 0 ? "bad" : ""}`}>{failed} failed</span>
        <span className="chip">{state.notifications.length} total</span>
      </div>

      <div className="segmented" role="tablist" aria-label="Filter messages" style={{ marginBottom: "1rem" }}>
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            className={filter === f ? "on" : ""}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="card">
        {notifications.length === 0 ? (
          <EmptyState>No messages match this filter.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Student</th>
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
                    <td>
                      <Link href={`/admin/students/${n.studentId}`}>
                        {studentName(n.studentId)}
                      </Link>
                    </td>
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
