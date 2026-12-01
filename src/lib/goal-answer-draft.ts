import type { GoalQuestion } from "./goal-questions";

export type GoalAnswerMode = "save" | "skip" | "verify" | "document_backed";
type Answer = {
  value_numeric: number | null;
  value_text: string | null;
  status: "answered" | "skipped";
  verified: boolean;
  financial_source: "staff_entered" | "self_reported" | "document_backed";
};
type Draft = { answer: Answer; error?: never } | { answer?: never; error: string };

/** Serialize only the chosen question's answer. Server access checks remain authoritative. */
export function goalAnswerDraft(
  question: GoalQuestion,
  raw: string,
  mode: GoalAnswerMode,
  staff: boolean,
): Draft {
  const elevated = mode === "verify" || mode === "document_backed";
  if (elevated && !staff) return { error: "Only authorized staff can verify an answer." };
  if (mode === "verify" && question.documentBackedRequired)
    return { error: "This condition requires reviewed lender documentation." };
  if (mode === "document_backed" && !question.documentBackedRequired)
    return { error: "Document-backed mode is not defined for this question." };
  const financial_source =
    mode === "document_backed" ? "document_backed" : staff ? "staff_entered" : "self_reported";
  if (mode === "skip")
    return {
      answer: {
        value_numeric: null,
        value_text: null,
        status: "skipped",
        verified: false,
        financial_source,
      },
    };
  const value = raw.trim();
  if (!value) return { error: "Enter an answer or choose Skip." };
  const numeric = question.kind === "number" ? Number(value) : null;
  if (
    numeric != null &&
    (!Number.isFinite(numeric) ||
      numeric < 0 ||
      (question.wholeNumber && !Number.isSafeInteger(numeric)))
  )
    return {
      error: question.wholeNumber
        ? "Enter a valid non-negative whole number or choose Skip."
        : "Enter a valid non-negative number or choose Skip.",
    };
  if (question.kind === "yes_no" && !["yes", "no"].includes(value))
    return { error: "Choose Yes, No or Skip." };
  if (question.kind === "application" && !["individual", "joint"].includes(value))
    return { error: "Choose an application type or Skip." };
  return {
    answer: {
      value_numeric: numeric,
      value_text:
        question.kind === "number"
          ? null
          : (question.key === "location_state" ? value.toUpperCase() : value).slice(0, 500),
      status: "answered",
      verified: elevated,
      financial_source,
    },
  };
}
