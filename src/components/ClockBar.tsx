"use client";

import { useEffect, useState } from "react";
import { formatIst } from "@/lib/time";
import { postAction } from "./shared";

// Simulated clock + fast-forward (brief §5). Advancing time runs the
// scheduler tick, so reminders, quiet-hours deferrals, retries and
// escalations all fire exactly as they would in production.
export default function ClockBar() {
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    setNow(data.now);
  }

  useEffect(() => {
    load();
  }, []);

  async function advance(hours: number) {
    setBusy(true);
    const result = await postAction({ type: "advance_clock", hours });
    setNow(result.now);
    setBusy(false);
    window.location.reload();
  }

  return (
    <div
      className="clockbar"
      title="Demo clock — fast-forward to watch reminders, quiet-hours deferrals and escalations fire"
    >
      <span className="clock-label">Demo clock</span>
      <span className="now">{now ? formatIst(now) : "…"}</span>
      {[1, 4, 12, 24].map((h) => (
        <button key={h} disabled={busy} onClick={() => advance(h)}>
          +{h}h
        </button>
      ))}
    </div>
  );
}
