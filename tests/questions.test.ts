import { describe, expect, it } from "vitest";
import { DEFAULT_QUESTIONS } from "@/lib/config";
import { nextQuestion, validateQuestions } from "@/lib/questions";

describe("adaptive question decision model", () => {
  it("never shows exam questions to a student who said no to exam prep", () => {
    const answers: Record<string, string | string[]> = {
      grade: "8",
      exam_prep: "no",
    };
    const seen: string[] = [];
    let q = nextQuestion(DEFAULT_QUESTIONS, answers);
    while (q) {
      seen.push(q.id);
      answers[q.id] = q.type === "multi" ? ["Sports"] : q.options?.[0] ?? "text";
      q = nextQuestion(DEFAULT_QUESTIONS, answers);
    }
    expect(seen).not.toContain("exam_which");
    expect(seen).not.toContain("exam_hours");
  });

  it("shows exam questions to a student preparing for an exam", () => {
    const answers: Record<string, string | string[]> = {
      grade: "9",
      exam_prep: "yes",
    };
    expect(nextQuestion(DEFAULT_QUESTIONS, answers)?.id).toBe("exam_which");
  });

  it("branches on interests", () => {
    const answers: Record<string, string | string[]> = {
      grade: "8",
      exam_prep: "no",
      interests: ["Coding"],
    };
    expect(nextQuestion(DEFAULT_QUESTIONS, answers)?.id).toBe("coding_level");
  });

  it("completes when every eligible question is answered", () => {
    const answers: Record<string, string | string[]> = {};
    let q = nextQuestion(DEFAULT_QUESTIONS, answers);
    let guard = 0;
    while (q && guard++ < 50) {
      answers[q.id] = q.type === "multi" ? ["Business"] : q.options?.[0] ?? "win";
      q = nextQuestion(DEFAULT_QUESTIONS, answers);
    }
    expect(q).toBeNull();
  });

  it("validates admin-edited trees", () => {
    expect(validateQuestions(DEFAULT_QUESTIONS)).toEqual([]);
    const broken = [
      { id: "a", text: "A?", type: "single" as const, options: ["x"], showIf: [{ questionId: "ghost", operator: "eq" as const, value: "x" }] },
    ];
    expect(validateQuestions(broken).length).toBeGreaterThan(0);
  });
});
