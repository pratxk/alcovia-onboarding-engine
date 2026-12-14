"use client";

import { use, useEffect, useState } from "react";

interface LinkInfo {
  ok: boolean;
  reason?: string;
  studentName?: string;
  parentName?: string;
  alreadySubmitted?: boolean;
}

function BrandHeader() {
  return (
    <div className="phone-brand">
      <span className="logo-mark" aria-hidden="true">A</span>
      <span>
        <span className="brand-name">Alcovia</span>
        <span className="brand-tag" style={{ display: "block" }}>
          Learning community · Grades 6–10
        </span>
      </span>
    </div>
  );
}

// Three steps a family goes through; `current` is 1-based.
function Stepper({ current }: { current: number }) {
  return (
    <div>
      <div className="stepper" aria-hidden="true">
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            className={`step ${step < current ? "done" : step === current ? "current" : ""}`}
          />
        ))}
      </div>
      <p className="cell-sub" style={{ marginTop: "-0.7rem", marginBottom: "1.1rem" }}>
        Step {current} of 3 ·{" "}
        {current === 1
          ? "Tell us about your child"
          : current === 2
            ? "Install the app"
            : "Meet the mentor"}
      </p>
    </div>
  );
}

export default function ParentOnboardingForm({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [form, setForm] = useState({
    parentName: "",
    studentName: "",
    studentPhone: "",
    school: "",
    grade: "8",
    city: "Gurugram",
    goals: "",
  });
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/onboard?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data: LinkInfo) => {
        setInfo(data);
        if (data.ok) {
          setForm((f) => ({
            ...f,
            parentName: data.parentName ?? "",
            studentName: data.studentName ?? "",
          }));
        }
      });
  }, [token]);

  if (!info) {
    return (
      <div className="phone-wrap">
        <div className="phone-frame">
          <BrandHeader />
          <div className="loading" role="status">
            <div className="spinner" />
            Checking your secure link…
          </div>
        </div>
      </div>
    );
  }

  if (!info.ok) {
    return (
      <div className="phone-wrap">
        <div className="phone-frame">
          <BrandHeader />
          <h1>This link is not valid</h1>
          <p className="sub">
            {info.reason === "expired"
              ? "This onboarding link has expired. Please ask your Alcovia coordinator to resend it — a fresh link takes seconds."
              : "This onboarding link could not be verified. Please use the exact link from your WhatsApp/SMS, or ask your coordinator to resend it."}
          </p>
          <div className="secure-note">
            <span aria-hidden="true">🔒</span>
            <span>
              For your family&rsquo;s safety, onboarding links are personal and
              expire. We never ask for payment details on this page.
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (done || info.alreadySubmitted) {
    return (
      <div className="phone-wrap">
        <div className="phone-frame">
          <BrandHeader />
          <Stepper current={2} />
          <div className="center">
            <div className="success-mark" aria-hidden="true">✓</div>
            <h1>Thank you!</h1>
          </div>
          <p className="sub center">
            {info.studentName}&rsquo;s onboarding form is submitted. We have sent
            the Alcovia app download link to your phone
            {form.studentPhone ? " and your child’s phone" : ""}.
          </p>
          <div className="secure-note">
            <span aria-hidden="true">📱</span>
            <span>
              <b>Next:</b> install the app and log in with your registered
              number. That first login tells us you&rsquo;re in — and stops the
              reminder messages.
            </span>
          </div>
          <p className="cell-sub center">
            Your coordinator will reach out to introduce the mentor.
          </p>
        </div>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/onboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, form }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (data.ok) setDone(true);
    else setError("Something went wrong. Please try again.");
  }

  return (
    <div className="phone-wrap">
      <div className="phone-frame">
        <BrandHeader />
        <Stepper current={1} />
        <h1>Welcome to Alcovia</h1>
        <p className="sub">
          Namaste {info.parentName}. Three minutes to set up{" "}
          {info.studentName}&rsquo;s program, mentor and app.
        </p>
        {error && <div className="notice bad">{error}</div>}
        <form onSubmit={submit}>
          <label htmlFor="parentName">Parent name</label>
          <input
            id="parentName"
            required
            autoComplete="name"
            value={form.parentName}
            onChange={(e) => setForm({ ...form, parentName: e.target.value })}
          />
          <label htmlFor="studentName">Student name</label>
          <input
            id="studentName"
            required
            value={form.studentName}
            onChange={(e) => setForm({ ...form, studentName: e.target.value })}
          />
          <label htmlFor="studentPhone">
            Student mobile <span className="sub">(optional, for the app link)</span>
          </label>
          <input
            id="studentPhone"
            inputMode="tel"
            autoComplete="tel"
            value={form.studentPhone}
            onChange={(e) => setForm({ ...form, studentPhone: e.target.value })}
            placeholder="10-digit mobile"
          />
          <label htmlFor="school">School</label>
          <input
            id="school"
            required
            value={form.school}
            onChange={(e) => setForm({ ...form, school: e.target.value })}
          />
          <div className="field-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div>
              <label htmlFor="grade">Grade</label>
              <select
                id="grade"
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
              >
                {["6", "7", "8", "9", "10"].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="city">City</label>
              <input
                id="city"
                required
                autoComplete="address-level2"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
          </div>
          <label htmlFor="goals">What do you most want for your child this year?</label>
          <textarea
            id="goals"
            rows={3}
            value={form.goals}
            onChange={(e) => setForm({ ...form, goals: e.target.value })}
            placeholder="e.g. Build strong maths foundations and study habits"
          />
          <button type="submit" className="block" style={{ marginTop: "1.2rem" }} disabled={submitting}>
            {submitting ? "Submitting…" : "Submit and get the app link"}
          </button>
        </form>
        <div className="secure-note">
          <span aria-hidden="true">🔒</span>
          <span>
            This is your family&rsquo;s personal, expiring link. Your details go
            only to your Alcovia coordinator and mentor.
          </span>
        </div>
      </div>
    </div>
  );
}
