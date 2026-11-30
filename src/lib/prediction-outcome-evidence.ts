const lenderSources = new Set(["lender_document", "lender_portal", "lender_direct_confirmation"]);

function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export interface OutcomeApplication {
  id: string;
  client_id: string;
  product_id: string | null;
  status: string;
  status_date: string;
}

export interface OutcomeEvidence {
  application_id: string;
  client_id: string;
  outcome_source: string;
  verification_status: string;
  outcome_date: string | null;
  evidence_document_id: string | null;
  verified_at: string | null;
  verified_by: string | null;
  approved_amount: number | null;
}

/** Preliminary label quality only. Even a passing record is not a training sample:
 * an immutable pre-application report and policy snapshot must also be bound server-side.
 */
export function outcomeLabelReadiness(
  application: OutcomeApplication,
  evidence: OutcomeEvidence | null | undefined,
  now: Date,
) {
  const reasons: string[] = [];
  const terminal = application.status === "approved" || application.status === "denied";
  if (!terminal) reasons.push("No recorded final lender decision.");
  if (!application.product_id) reasons.push("Exact catalog product is missing.");
  if (!evidence) reasons.push("No outcome evidence recorded.");
  else {
    if (
      evidence.application_id !== application.id ||
      evidence.client_id !== application.client_id
    )
      reasons.push("Outcome does not match this application.");
    if (
      evidence.verification_status !== "staff_verified" ||
      !lenderSources.has(evidence.outcome_source) ||
      !evidence.verified_by ||
      !evidence.evidence_document_id
    )
      reasons.push("Staff-verified lender evidence document is required for model labels.");
    const statusTime = Date.parse(application.status_date);
    const verifiedTime = Date.parse(evidence.verified_at ?? "");
    const date = evidence.outcome_date ?? "";
    const nowTime = now.getTime();
    if (
      !validDate(date) ||
      !Number.isFinite(statusTime) ||
      !Number.isFinite(verifiedTime) ||
      !Number.isFinite(nowTime) ||
      statusTime > verifiedTime ||
      verifiedTime > nowTime ||
      Date.parse(date) > verifiedTime ||
      date !== new Date(statusTime).toISOString().slice(0, 10)
    )
      reasons.push("Decision date and verification must agree with the recorded final status.");
    if (application.status === "denied" && evidence.approved_amount != null)
      reasons.push("A denied application cannot supply an approved amount.");
  }
  const labelReady = reasons.length === 0;
  const amountReady =
    labelReady &&
    application.status === "approved" &&
    evidence?.approved_amount != null &&
    Number.isFinite(evidence.approved_amount) &&
    evidence.approved_amount > 0;
  return {
    labelReady,
    amountReady,
    reasons,
    trainingReady: false as const,
    trainingBlocker: "Immutable pre-application report, request and policy snapshot not linked.",
  };
}

/** Form guard; server RLS remains authoritative. Never infer an outcome date. */
export function validateOutcomeDraft(input: {
  savedStatus: string;
  editedStatus: string;
  verification: string;
  source: string;
  date: string;
  amount: string;
  apr: string;
  term: string;
  now: Date;
}): string | null {
  if (input.savedStatus !== input.editedStatus)
    return "Save the application status before recording outcome evidence.";
  if (input.date && (!validDate(input.date) || Date.parse(input.date) > input.now.getTime()))
    return "Enter a valid decision date that is not in the future.";
  if (input.verification === "staff_verified") {
    if (!lenderSources.has(input.source)) return "Select a lender-sourced outcome.";
    if (!["approved", "denied"].includes(input.savedStatus))
      return "Save the final lender decision before verifying outcome evidence.";
    if (!input.date) return "Enter the lender's actual decision date before verification.";
  }
  for (const [label, value] of [
    ["Approved amount", input.amount],
    ["APR", input.apr],
    ["Term", input.term],
  ] as const) {
    if (value.trim() === "") continue;
    const number = Number(value);
    if (
      !Number.isFinite(number) ||
      number < 0 ||
      (label === "Approved amount" && number === 0) ||
      (label === "Term" && (!Number.isSafeInteger(number) || number <= 0))
    )
      return `${label} is invalid.`;
    if (input.savedStatus !== "approved")
      return "Approval amounts, APR and terms require a recorded approval.";
  }
  return null;
}
