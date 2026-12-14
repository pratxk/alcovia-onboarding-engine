import type { Question, QuestionCondition } from "./types";

// Stage 5 decision model.
//
// Deliberately rule-based, not an LLM: the question set is small, ops must
// be able to edit it without a deploy, and the hard requirement is that a
// student is NEVER shown content contradicting an earlier answer. Rules
// give that guarantee by construction - a question is eligible only when
// every condition holds against the answers so far, so exam-prep questions
// physically cannot appear for a student who said "no" to exam prep.
// An LLM belongs downstream: classifying the free-text goal, drafting the
// mentor brief, suggesting (never auto-publishing) new questions.

export function conditionHolds(
  condition: QuestionCondition,
  answers: Record<string, string | string[]>,
): boolean {
  const answer = answers[condition.questionId];
  switch (condition.operator) {
    case "answered":
      return answer !== undefined;
    case "eq":
      return answer === condition.value;
    case "neq":
      return answer !== undefined && answer !== condition.value;
    case "includes":
      return Array.isArray(answer) && answer.includes(condition.value ?? "");
    case "not_includes":
      return (
        Array.isArray(answer) && !answer.includes(condition.value ?? "")
      );
    default:
      return false;
  }
}

export function isEligible(
  question: Question,
  answers: Record<string, string | string[]>,
): boolean {
  return question.showIf.every((c) => conditionHolds(c, answers));
}

// The next question to ask, or null when onboarding is complete.
// Order is the order in the (admin-editable) question list.
export function nextQuestion(
  questions: Question[],
  answers: Record<string, string | string[]>,
): Question | null {
  for (const question of questions) {
    if (answers[question.id] !== undefined) continue;
    if (isEligible(question, answers)) return question;
  }
  return null;
}

export function onboardingProgress(
  questions: Question[],
  answers: Record<string, string | string[]>,
): { answered: number; totalEligible: number; complete: boolean } {
  const eligible = questions.filter(
    (q) => answers[q.id] !== undefined || isEligible(q, answers),
  );
  const answered = eligible.filter((q) => answers[q.id] !== undefined).length;
  return {
    answered,
    totalEligible: eligible.length,
    complete: nextQuestion(questions, answers) === null,
  };
}

// Validate an admin-edited question tree before saving, so a bad edit
// cannot break onboarding for live students.
export function validateQuestions(questions: Question[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const q of questions) {
    if (!q.id || !q.text) errors.push("Every question needs an id and text.");
    if (ids.has(q.id)) errors.push(`Duplicate question id: ${q.id}`);
    ids.add(q.id);
    if ((q.type === "single" || q.type === "multi") && !q.options?.length) {
      errors.push(`Question ${q.id} needs options.`);
    }
  }
  for (const q of questions) {
    for (const c of q.showIf ?? []) {
      if (!ids.has(c.questionId)) {
        errors.push(
          `Question ${q.id} depends on unknown question ${c.questionId}.`,
        );
      }
      if (c.questionId === q.id) {
        errors.push(`Question ${q.id} depends on itself.`);
      }
    }
  }
  return errors;
}
