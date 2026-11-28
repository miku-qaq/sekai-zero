import {
  questionBank,
  type ExamLevel,
  type ExamQuestion,
} from "../content/infra/practice.ts";

export interface Attempt {
  form: "a" | "b";
  only: string[] | null;
  answers: Record<string, string>;
  submitted: boolean;
}
export const freshAttempt = (form: Attempt["form"] = "a"): Attempt => ({
  form,
  only: null,
  answers: {},
  submitted: false,
});
export function questions(level: ExamLevel, attempt: Attempt): ExamQuestion[] {
  return questionBank.filter(
    (q) =>
      q.level === level &&
      q.id.split("-")[1].startsWith(attempt.form) &&
      (attempt.only === null || attempt.only.includes(q.id)),
  );
}
export function numeric(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
}
export function answered(q: ExamQuestion, raw: string | undefined) {
  if (raw === undefined) return false;
  const value = numeric(raw);
  if (value === undefined) return false;
  return q.options
    ? Number.isInteger(value) && value >= 0 && value < q.options.length
    : true;
}
export function correct(q: ExamQuestion, attempt: Attempt) {
  const raw = attempt.answers[q.id];
  return answered(q, raw) && Math.abs(Number(raw) - q.answer) <= 1e-6;
}
export function decodeAttempt(text: string, level: ExamLevel): Attempt {
  try {
    const value = JSON.parse(text);
    if (
      value.version !== 1 ||
      !["a", "b"].includes(value.form) ||
      !value.answers ||
      typeof value.answers !== "object"
    )
      return freshAttempt();
    const attempt = freshAttempt(value.form);
    const all = questions(level, attempt);
    if (Array.isArray(value.only)) {
      const valid = all.filter((q) => value.only.includes(q.id)).map((q) => q.id);
      if (valid.length) attempt.only = valid;
    }
    const active = questions(level, attempt);
    for (const q of active)
      if (typeof value.answers[q.id] === "string")
        attempt.answers[q.id] = value.answers[q.id].slice(0, 96);
    attempt.submitted =
      value.submitted === true &&
      active.every((q) => answered(q, attempt.answers[q.id]));
    return attempt;
  } catch {
    return freshAttempt();
  }
}
