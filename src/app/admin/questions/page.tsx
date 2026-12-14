"use client";

import { useEffect, useState } from "react";
import { postAction, useAppState, Loading } from "@/components/shared";

export default function QuestionsPage() {
  const { state, reload } = useAppState();
  const [text, setText] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (state && text === null) {
      setText(JSON.stringify(state.questions, null, 2));
    }
  }, [state, text]);

  if (!state || text === null) return <Loading label="Loading question tree…" />;

  async function save() {
    let questions;
    try {
      questions = JSON.parse(text!);
    } catch {
      setErrors(["That is not valid JSON."]);
      return;
    }
    const result = await postAction({ type: "update_questions", questions });
    if (result.ok) {
      setErrors([]);
      setSaved(true);
      await reload();
      setTimeout(() => setSaved(false), 2500);
    } else {
      setErrors(result.errors ?? ["Could not save."]);
    }
  }

  return (
    <>
      <div className="page-head">
        <p className="eyebrow">Admin · Stage 5</p>
        <h1>Adaptive question tree</h1>
        <p className="sub">
          The Stage 5 decision model, editable without a code deploy. Each
          question may carry <code>showIf</code> conditions on earlier answers —
          a question is only ever shown when every condition holds, so a student
          who says “no” to exam prep can never be shown exam questions. Rules,
          not an LLM, decide eligibility: the set is small, ops must edit it
          safely, and the no-contradiction guarantee must be absolute. An LLM
          earns its place downstream — classifying the free-text goal, drafting
          the mentor brief — never gating what a student sees.
        </p>
      </div>
      {saved && <div className="notice ok">Question tree saved and live.</div>}
      {errors.length > 0 && (
        <div className="notice bad">
          {errors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}

      <div className="grid cols-2">
        <div className="card">
          <h3>Current tree</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Question</th>
                  <th>Type</th>
                  <th>Shown when</th>
                </tr>
              </thead>
              <tbody>
                {state.questions.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <span className="mono">{q.id}</span>
                      <br />
                      {q.text}
                    </td>
                    <td>
                      <span className="chip">{q.type}</span>
                    </td>
                    <td>
                      {q.showIf.length === 0 ? (
                        <span className="cell-sub">always</span>
                      ) : (
                        q.showIf
                          .map((c) => `${c.questionId} ${c.operator} ${c.value ?? ""}`)
                          .join(" AND ")
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <h3>Edit (JSON, validated on save)</h3>
          <textarea
            className="code"
            rows={28}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Question tree JSON"
            spellCheck={false}
          />
          <div className="row" style={{ marginTop: "0.9rem" }}>
            <button onClick={save}>Save question tree</button>
            <button
              className="ghost"
              onClick={() => setText(JSON.stringify(state.questions, null, 2))}
            >
              Discard edits
            </button>
          </div>
          <p className="hint">
            Invalid trees are rejected with reasons — a broken tree can never
            reach students.
          </p>
        </div>
      </div>
    </>
  );
}
