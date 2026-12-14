"use client";

import Link from "next/link";
import { use, useState } from "react";
import {
  postStudent,
  useAppState,
  EmptyState,
  Loading,
  StageChip,
} from "@/components/shared";
import { nextQuestion, onboardingProgress } from "@/lib/questions";

// Simulates the student's phone: app install ping, first login, adaptive
// onboarding questions, daily study log.
export default function StudentApp({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state, reload } = useAppState();
  const [selected, setSelected] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  if (!state) {
    return (
      <div className="phone-wrap">
        <div className="phone-frame">
          <Loading label="Opening the Alcovia app…" />
        </div>
      </div>
    );
  }
  const student = state.students.find((s) => s.id === id);
  if (!student) {
    return (
      <div className="phone-wrap">
        <div className="phone-frame">
          <EmptyState>Student not found.</EmptyState>
        </div>
      </div>
    );
  }

  const question =
    student.stage === "in_app_onboarding"
      ? nextQuestion(state.questions, student.answers)
      : null;
  const progress = onboardingProgress(state.questions, student.answers);
  const progressPct =
    progress.totalEligible > 0
      ? Math.min(100, Math.round((progress.answered / progress.totalEligible) * 100))
      : 0;

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    await postStudent({ studentId: id, action, ...extra });
    setSelected([]);
    setTextAnswer("");
    await reload();
    setBusy(false);
  }

  return (
    <div className="phone-wrap">
      <div className="phone-frame">
        <div className="phone-brand">
          <span className="logo-mark" aria-hidden="true">A</span>
          <span>
            <span className="brand-name">Alcovia</span>
            <span className="brand-tag" style={{ display: "block" }}>
              Student app · simulated
            </span>
          </span>
          <span style={{ marginLeft: "auto" }}>
            <StageChip stage={student.stage} />
          </span>
        </div>

        <h1>Hi {student.studentName.split(" ")[0]}!</h1>

        {student.stage === "awaiting_parent_form" && (
          <>
            <p className="sub">
              We&rsquo;re waiting for your parent to complete the onboarding
              form. Once they do, you&rsquo;ll get the app download link and
              your journey begins.
            </p>
            <div className="secure-note">
              <span aria-hidden="true">👨‍👩‍👧</span>
              <span>
                Ask your parent to open the link we sent them on WhatsApp — it
                takes about three minutes.
              </span>
            </div>
          </>
        )}

        {student.stage === "awaiting_app_install" && (
          <>
            <p className="sub">
              Your parent completed the form — you&rsquo;re almost in. Install
              the app and log in; your first login is how we know you&rsquo;ve
              arrived, and it stops the reminder messages.
            </p>
            {!student.appInstalledAt ? (
              <button className="block" disabled={busy} onClick={() => act("install")}>
                Install the Alcovia app
              </button>
            ) : (
              <>
                <div className="notice ok">App installed ✓ One last step:</div>
                <button className="block" disabled={busy} onClick={() => act("login")}>
                  Log in with my number
                </button>
              </>
            )}
          </>
        )}

        {student.stage === "in_app_onboarding" && question && (
          <>
            <p className="cell-sub" style={{ margin: 0 }}>
              Getting to know you · question {progress.answered + 1} of about{" "}
              {progress.totalEligible}
            </p>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <h3 style={{ fontSize: "1.12rem", marginTop: 0 }}>{question.text}</h3>
            {question.helpText && (
              <p className="sub" style={{ fontSize: "0.88rem" }}>
                {question.helpText}
              </p>
            )}
            <p className="cell-sub">
              Your answers shape what comes next — you&rsquo;ll never be asked
              something that contradicts what you already told us.
            </p>

            {question.type === "single" &&
              question.options?.map((option) => (
                <button
                  key={option}
                  className="option-btn"
                  disabled={busy}
                  onClick={() => act("answer", { questionId: question.id, answer: option })}
                >
                  <span className="tick" aria-hidden="true" />
                  {option}
                </button>
              ))}

            {question.type === "multi" && (
              <>
                <p className="cell-sub">Pick up to 3.</p>
                {question.options?.map((option) => (
                  <button
                    key={option}
                    className={`option-btn ${selected.includes(option) ? "selected" : ""}`}
                    aria-pressed={selected.includes(option)}
                    onClick={() =>
                      setSelected((prev) =>
                        prev.includes(option)
                          ? prev.filter((o) => o !== option)
                          : [...prev, option].slice(0, 3),
                      )
                    }
                  >
                    <span className="tick" aria-hidden="true">
                      {selected.includes(option) ? "✓" : ""}
                    </span>
                    {option}
                  </button>
                ))}
                <button
                  className="block"
                  style={{ marginTop: "0.8rem" }}
                  disabled={selected.length === 0 || busy}
                  onClick={() => act("answer", { questionId: question.id, answer: selected })}
                >
                  Continue
                </button>
              </>
            )}

            {question.type === "text" && (
              <>
                <textarea
                  rows={3}
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder="In your own words…"
                  aria-label={question.text}
                />
                <button
                  className="block"
                  style={{ marginTop: "0.8rem" }}
                  disabled={!textAnswer.trim() || busy}
                  onClick={() =>
                    act("answer", { questionId: question.id, answer: textAnswer.trim() })
                  }
                >
                  Finish onboarding
                </button>
              </>
            )}
          </>
        )}

        {student.stage === "active" && (
          <>
            <p className="sub">
              You&rsquo;re all set. Log your study every day, meet your mentor,
              and build something real.
            </p>
            <button className="block" disabled={busy} onClick={() => act("study_log")}>
              Submit today&rsquo;s study log
            </button>
            {Object.keys(student.answers).length > 0 && (
              <>
                <h3>Your onboarding answers</h3>
                <dl className="dl" style={{ gridTemplateColumns: "110px 1fr" }}>
                  {Object.entries(student.answers).map(([k, v]) => (
                    <div key={k} style={{ display: "contents" }}>
                      <dt>{k}</dt>
                      <dd>{Array.isArray(v) ? v.join(", ") : v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </>
        )}

        <p style={{ marginTop: "1.6rem", fontSize: "0.85rem" }} className="center">
          <Link href={`/admin/students/${student.id}`}>
            ← Back to admin view of this student
          </Link>
        </p>
      </div>
    </div>
  );
}
