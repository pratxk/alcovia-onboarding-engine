"use client";

import { useEffect, useState } from "react";
import { postAction, useAppState, Loading } from "@/components/shared";
import type { EngineConfig } from "@/lib/types";

export default function ConfigPage() {
  const { state, reload } = useAppState();
  const [config, setConfig] = useState<EngineConfig | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (state && !config) setConfig(structuredClone(state.config));
  }, [state, config]);

  if (!state || !config) return <Loading label="Loading configuration…" />;

  function numberField(label: string, key: keyof EngineConfig, hint: string) {
    return (
      <div>
        <label htmlFor={key}>{label}</label>
        <input
          id={key}
          type="number"
          value={config![key] as number}
          onChange={(e) => setConfig({ ...config!, [key]: Number(e.target.value) })}
        />
        <div className="hint">{hint}</div>
      </div>
    );
  }

  async function save() {
    await postAction({ type: "update_config", config });
    setSaved(true);
    await reload();
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <>
      <div className="page-head">
        <p className="eyebrow">Admin · Settings</p>
        <h1>Engine configuration</h1>
        <p className="sub">
          Reminder cadence, quiet hours, escalation rules and message templates
          — all editable here, no code deploy. Changes apply to the next
          scheduler tick.
        </p>
      </div>
      {saved && <div className="notice ok">Configuration saved and live.</div>}

      <div className="card settings-section">
        <div className="section-head">
          <h3>Reminders &amp; quiet hours</h3>
          <p>
            Families are only ever messaged inside the IST window. A reminder
            due at 10 PM goes out at 8 AM next day — deferred, never skipped,
            never sent at night.
          </p>
        </div>
        <div className="field-grid">
          {numberField("Reminder interval (hours)", "reminderIntervalHours", "Brief default: every 4 hours.")}
          {numberField(
            "Max reminders before escalation",
            "maxRemindersBeforeEscalation",
            "After this many, automation stops and the CRO gets an escalation with full context. Default 6 ≈ 2 days.",
          )}
          {numberField("Quiet hours start (IST hour)", "quietHoursStart", "Notifications only go out from this hour. Default 8 (8 AM).")}
          {numberField("Quiet hours end (IST hour)", "quietHoursEnd", "…until this hour. Default 20 (8 PM).")}
        </div>
      </div>

      <div className="card settings-section">
        <div className="section-head">
          <h3>Links &amp; channels</h3>
          <p>How long the secure parent link lives, and the order channels are tried in.</p>
        </div>
        <div className="field-grid">
          {numberField(
            "Onboarding link expiry (hours)",
            "onboardingLinkExpiryHours",
            "Secure parent link lifetime. Resending issues a fresh link.",
          )}
          <div>
            <label htmlFor="channelOrder">Channel order (primary → fallback)</label>
            <select
              id="channelOrder"
              value={config.channelOrder.join(",")}
              onChange={(e) =>
                setConfig({
                  ...config,
                  channelOrder: e.target.value.split(",") as EngineConfig["channelOrder"],
                })
              }
            >
              <option value="whatsapp,sms,email">WhatsApp → SMS → Email</option>
              <option value="sms,whatsapp,email">SMS → WhatsApp → Email</option>
              <option value="email,whatsapp,sms">Email → WhatsApp → SMS</option>
            </select>
            <div className="hint">
              A permanent failure on one channel falls back to the next automatically.
            </div>
          </div>
        </div>
      </div>

      <div className="card settings-section">
        <div className="section-head">
          <h3>Engagement (Stage 6)</h3>
          <p>Study-log nudges and inactivity escalation for active students.</p>
        </div>
        <div className="field-grid">
          {numberField("Study-log cutoff (IST hour)", "studyLogCutoffHourIst", "Nudge the student if no study log by this hour.")}
          {numberField("Inactivity escalation (days)", "inactivityEscalationDays", "Escalate to the CRO after this many inactive days.")}
        </div>
      </div>

      <div className="card settings-section">
        <div className="section-head">
          <h3>Message templates</h3>
          <p>
            Variables like <code>{"{{studentName}}"}</code> are filled per
            student at send time.
          </p>
        </div>
        {Object.entries(config.templates).map(([kind, template]) => (
          <div key={kind}>
            <label htmlFor={`tpl-${kind}`} style={{ textTransform: "capitalize" }}>
              {kind.replaceAll("_", " ")}
            </label>
            <textarea
              id={`tpl-${kind}`}
              rows={2}
              value={template}
              onChange={(e) =>
                setConfig({
                  ...config,
                  templates: { ...config.templates, [kind]: e.target.value },
                })
              }
            />
          </div>
        ))}
      </div>

      <div className="save-bar">
        <button onClick={save}>Save configuration</button>
        <span className="cell-sub">
          {saved ? "Saved ✓" : "Applies to the next scheduler tick — no deploy needed."}
        </span>
      </div>
    </>
  );
}
