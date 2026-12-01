import type { MatchEvaluation } from "@/lib/match-engine";
import { isOfficialProductUrl, researchIsStale, validHttpsUrl } from "./lender-research";
import { datedTermLead } from "./dated-term-research";
import { SOFI_BUSINESS_ID } from "./sofi-requirements";

export const SCENARIO_TIERS = ["conservative", "medium", "expanded"] as const;
export type ScenarioTier = (typeof SCENARIO_TIERS)[number];
export type ScenarioAmounts = Record<ScenarioTier, number | null>;

export interface PlannerProduct {
  id: string;
  name: string;
  lender: string;
  product_type: string;
  amount_kind: string;
  published_min_amount: number | null;
  published_max_amount: number | null;
  source_verified_on: string | null;
  published_apr_min: number | null;
  published_apr_max: number | null;
  apr_source_url: string | null;
  apr_as_of: string | null;
  published_term_min_months: number | null;
  published_term_max_months: number | null;
  term_source_url: string | null;
  term_as_of: string | null;
  pull_type: string;
  pull_risk_source_url: string | null;
  pull_risk_verified_on: string | null;
  official_url: string | null;
}

export interface PlannerItemInput {
  product: PlannerProduct;
  amounts: ScenarioAmounts;
  termMonths: number | null;
}

export interface PaymentRange {
  low: number | null;
  high: number | null;
  reason: string;
  termMonths: number | null;
  aprMin: number | null;
  aprMax: number | null;
  sourceUrl: string | null;
  sourceDate: string | null;
  aprSourceUrl: string | null;
  aprSourceDate: string | null;
}

export interface AffordabilityInput {
  goalType: "personal" | "business";
  monthlyGrossIncome: number | null;
  existingMonthlyDebtPayments: number | null;
  monthlyNetCashFlow: number | null;
  provenance: string;
}

export interface TierScenario {
  tier: ScenarioTier;
  cashTotal: number | null;
  knownCashSubtotal: number;
  revolvingLimitTotal: number | null;
  knownRevolvingSubtotal: number;
  unknownAmountProducts: string[];
  paymentLow: number | null;
  paymentHigh: number | null;
  knownPaymentLowSubtotal: number;
  knownPaymentHighSubtotal: number;
  unknownPaymentProducts: string[];
  existingDti: number | null;
  scenarioDtiLow: number | null;
  scenarioDtiHigh: number | null;
  remainingMonthlyIncomeLow: number | null;
  remainingMonthlyIncomeHigh: number | null;
  remainingBusinessCashFlowLow: number | null;
  remainingBusinessCashFlowHigh: number | null;
  affordabilityNote: string;
  assumptions: string[];
}

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const validBound = (value: number | null) =>
  value == null || (Number.isFinite(value) && value >= 0);

function validRange(min: number | null, max: number | null): boolean {
  return validBound(min) && validBound(max) && (min == null || max == null || min <= max);
}
const roundPercent = (value: number) => Math.round(value * 10) / 10;
const validAmount = (value: number | null): value is number =>
  value != null && Number.isFinite(value) && value > 0;

/** Amortization of a principal at an assumed nominal annual interest rate. */
export function amortizingPayment(
  amount: number,
  nominalAnnualRatePct: number,
  termMonths: number,
): number | null {
  if (
    ![amount, nominalAnnualRatePct, termMonths].every(Number.isFinite) ||
    amount <= 0 ||
    nominalAnnualRatePct < 0 ||
    termMonths <= 0 ||
    !Number.isInteger(termMonths)
  )
    return null;
  const monthlyRate = nominalAnnualRatePct / 100 / 12;
  if (monthlyRate === 0) return roundMoney(amount / termMonths);
  const payment = (amount * monthlyRate) / -Math.expm1(-termMonths * Math.log1p(monthlyRate));
  return Number.isFinite(payment) ? roundMoney(payment) : null;
}

function currentSource(url: string | null, date: string | null, now: Date): boolean {
  return Boolean(url && date && validHttpsUrl(url) && !researchIsStale(date, now));
}

export function currentPlannerPull(product: PlannerProduct, now = new Date()): string {
  return currentSource(product.pull_risk_source_url, product.pull_risk_verified_on, now)
    ? product.pull_type
    : "unknown";
}

export function marketingComparison(
  amount: number | null,
  product: PlannerProduct,
  now = new Date(),
): "unknown" | "within" | "below" | "above" {
  if (
    !validAmount(amount) ||
    !currentSource(product.official_url, product.source_verified_on, now) ||
    !validRange(product.published_min_amount, product.published_max_amount) ||
    (product.published_min_amount == null && product.published_max_amount == null)
  )
    return "unknown";
  if (product.published_min_amount != null && amount < product.published_min_amount) return "below";
  if (product.published_max_amount != null && amount > product.published_max_amount) return "above";
  return "within";
}

/** Exact options are usable only when the reviewed term source matches the dated lead. */
export function reviewedTermOptions(
  product: PlannerProduct,
  now = new Date(),
): readonly number[] | undefined {
  const lead = datedTermLead(product, now);
  if (
    !lead?.options ||
    lead.sourceUrl !== product.term_source_url ||
    lead.asOf !== product.term_as_of ||
    lead.minMonths !== product.published_term_min_months ||
    lead.maxMonths !== product.published_term_max_months
  )
    return undefined;
  return lead.options;
}

export const APR_SENSITIVITY_NOTE =
  "Illustration only: treats marketed APR as the nominal annual interest rate and assumes equal monthly payments with no separate fees. APR can include fees; this is not the lender’s actual payment, rate/term offer, or a guaranteed upper/lower bound.";

export function documentedPaymentRange(
  product: PlannerProduct,
  amount: number | null,
  termMonths: number | null,
  now = new Date(),
): PaymentRange {
  const base = {
    low: null,
    high: null,
    termMonths,
    aprMin: product.published_apr_min,
    aprMax: product.published_apr_max,
    sourceUrl: product.term_source_url,
    sourceDate: product.term_as_of,
    aprSourceUrl: product.apr_source_url,
    aprSourceDate: product.apr_as_of,
  };
  if (product.amount_kind !== "loan_cash")
    return {
      ...base,
      reason:
        "No amortizing payment inferred for a card, credit line, card feature, or unknown amount type.",
    };
  if (product.id === SOFI_BUSINESS_ID)
    return {
      ...base,
      reason:
        "Offer-based fixed-fee working capital requires its actual repayment schedule; APR amortization is not applicable.",
    };
  if (!validAmount(amount))
    return {
      ...base,
      reason: "Enter a positive hypothetical loan request amount; it is not an expected approval.",
    };
  if (!validRange(product.published_min_amount, product.published_max_amount))
    return { ...base, reason: "Documented amount range is invalid; payment remains Unknown." };
  if (
    (product.published_min_amount != null || product.published_max_amount != null) &&
    !currentSource(product.official_url, product.source_verified_on, now)
  )
    return { ...base, reason: "Marketed amount source requires review; payment remains Unknown." };
  if (["below", "above"].includes(marketingComparison(amount, product, now)))
    return { ...base, reason: "Request amount is outside the documented marketed range." };
  if (
    product.published_term_min_months == null ||
    product.published_term_max_months == null ||
    !currentSource(product.term_source_url, product.term_as_of, now) ||
    !product.official_url ||
    !isOfficialProductUrl(product.official_url, product.term_source_url!)
  )
    return {
      ...base,
      reason: "Term source is missing or requires review; payment remains Unknown.",
    };
  if (
    !validRange(product.published_term_min_months, product.published_term_max_months) ||
    [product.published_term_min_months, product.published_term_max_months].some(
      (n) => n != null && (!Number.isSafeInteger(n) || n <= 0),
    )
  )
    return { ...base, reason: "Documented term range is invalid; payment remains Unknown." };
  if (termMonths == null || !Number.isSafeInteger(termMonths) || termMonths <= 0)
    return { ...base, reason: "Choose a hypothetical term within the documented range." };
  if (
    (product.published_term_min_months != null && termMonths < product.published_term_min_months) ||
    (product.published_term_max_months != null && termMonths > product.published_term_max_months)
  )
    return {
      ...base,
      reason: "The selected term is outside the documented range; payment is not calculated.",
    };
  const options = reviewedTermOptions(product, now);
  if (options && !options.includes(termMonths))
    return { ...base, reason: "Selected term is not one of the exact documented options." };
  if (
    product.published_apr_min == null ||
    product.published_apr_max == null ||
    !currentSource(product.apr_source_url, product.apr_as_of, now) ||
    !product.official_url ||
    !isOfficialProductUrl(product.official_url, product.apr_source_url!)
  )
    return {
      ...base,
      reason: "APR source is missing or requires review; payment remains Unknown.",
    };
  const aprMin = product.published_apr_min;
  const aprMax = product.published_apr_max;
  if (
    !Number.isFinite(aprMin) ||
    !Number.isFinite(aprMax) ||
    aprMin < 0 ||
    aprMax > 100 ||
    aprMin > aprMax
  )
    return { ...base, reason: "Documented APR range is inconsistent." };
  const low = amortizingPayment(amount, aprMin, termMonths);
  const high = amortizingPayment(amount, aprMax, termMonths);
  if (low == null || high == null)
    return { ...base, reason: "Payment inputs are invalid; payment remains Unknown." };
  return {
    ...base,
    low,
    high,
    reason:
      APR_SENSITIVITY_NOTE +
      (options ? "" : " Exact term availability is not established by endpoints alone."),
    termMonths,
    aprMin,
    aprMax,
  };
}

function affordabilityUnknown(
  input: AffordabilityInput,
  reason: string,
): Pick<
  TierScenario,
  | "existingDti"
  | "scenarioDtiLow"
  | "scenarioDtiHigh"
  | "remainingMonthlyIncomeLow"
  | "remainingMonthlyIncomeHigh"
  | "remainingBusinessCashFlowLow"
  | "remainingBusinessCashFlowHigh"
  | "affordabilityNote"
> {
  return {
    existingDti: null,
    scenarioDtiLow: null,
    scenarioDtiHigh: null,
    remainingMonthlyIncomeLow: null,
    remainingMonthlyIncomeHigh: null,
    remainingBusinessCashFlowLow: null,
    remainingBusinessCashFlowHigh: null,
    affordabilityNote: `${reason} Source/provenance: ${input.provenance}. No affordability threshold or approval conclusion is inferred.`,
  };
}

export function calculateTierScenario(
  items: PlannerItemInput[],
  tier: ScenarioTier,
  affordability: AffordabilityInput,
  now = new Date(),
): TierScenario {
  let knownCashSubtotal = 0;
  let knownRevolvingSubtotal = 0;
  let knownPaymentLowSubtotal = 0;
  let knownPaymentHighSubtotal = 0;
  let unknownCash = false;
  let unknownRevolving = false;
  const unknownAmountProducts: string[] = [];
  const unknownPaymentProducts: string[] = [];
  let anyAmount = false;
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.product.id, (counts.get(item.product.id) ?? 0) + 1);
  const reportedDuplicates = new Set<string>();

  for (const item of items) {
    const amount = item.amounts[tier];
    const label = `${item.product.lender} — ${item.product.name}`;
    if ((counts.get(item.product.id) ?? 0) > 1) {
      unknownCash = true;
      unknownRevolving = true;
      if (!reportedDuplicates.has(item.product.id)) {
        reportedDuplicates.add(item.product.id);
        unknownAmountProducts.push(`${label} (duplicate product; reconcile requests)`);
        unknownPaymentProducts.push(`${label} (duplicate product)`);
      }
      continue;
    }
    if (!validAmount(amount)) {
      unknownAmountProducts.push(label);
      if (item.product.amount_kind === "loan_cash") unknownCash = true;
      else if (["credit_limit", "available_credit"].includes(item.product.amount_kind))
        unknownRevolving = true;
      else {
        unknownCash = true;
        unknownRevolving = true;
      }
      unknownPaymentProducts.push(label);
      continue;
    }
    if (!["loan_cash", "credit_limit", "available_credit"].includes(item.product.amount_kind)) {
      unknownCash = true;
      unknownRevolving = true;
      unknownAmountProducts.push(label);
      unknownPaymentProducts.push(label);
      continue;
    }
    anyAmount = true;
    if (item.product.amount_kind === "loan_cash") {
      knownCashSubtotal += amount;
      const payment = documentedPaymentRange(item.product, amount, item.termMonths, now);
      if (payment.low == null || payment.high == null) unknownPaymentProducts.push(label);
      else {
        knownPaymentLowSubtotal += payment.low;
        knownPaymentHighSubtotal += payment.high;
      }
    } else {
      // Credit limits and available card credit are never added to cash funding or treated as a drawn balance.
      knownRevolvingSubtotal += amount;
      unknownPaymentProducts.push(`${label} (revolving balance/payment unknown)`);
    }
  }

  const paymentsComplete = anyAmount && unknownPaymentProducts.length === 0;
  const paymentLow = paymentsComplete ? roundMoney(knownPaymentLowSubtotal) : null;
  const paymentHigh = paymentsComplete ? roundMoney(knownPaymentHighSubtotal) : null;
  let affordabilityMath = affordabilityUnknown(
    affordability,
    !anyAmount
      ? "No positive scenario amounts were entered."
      : !paymentsComplete
        ? "Affordability is Unknown because at least one payment or revolving balance/payment is Unknown."
        : "Affordability inputs are incomplete.",
  );
  if (paymentsComplete && paymentLow != null && paymentHigh != null) {
    if (
      affordability.goalType === "personal" &&
      affordability.monthlyGrossIncome != null &&
      Number.isFinite(affordability.monthlyGrossIncome) &&
      affordability.monthlyGrossIncome > 0 &&
      affordability.existingMonthlyDebtPayments != null &&
      Number.isFinite(affordability.existingMonthlyDebtPayments) &&
      affordability.existingMonthlyDebtPayments >= 0
    ) {
      const income = affordability.monthlyGrossIncome;
      const debt = affordability.existingMonthlyDebtPayments;
      affordabilityMath = {
        existingDti: roundPercent((debt / income) * 100),
        scenarioDtiLow: roundPercent(((debt + paymentLow) / income) * 100),
        scenarioDtiHigh: roundPercent(((debt + paymentHigh) / income) * 100),
        remainingMonthlyIncomeLow: roundMoney(income - debt - paymentHigh),
        remainingMonthlyIncomeHigh: roundMoney(income - debt - paymentLow),
        remainingBusinessCashFlowLow: null,
        remainingBusinessCashFlowHigh: null,
        affordabilityNote: `Personal goal sensitivity only: existing debt plus APR-equivalent illustrative loan payments divided by goal-specific gross income. Source/provenance: ${affordability.provenance}. No lender DTI definition, threshold or approval is inferred.`,
      };
    } else if (
      affordability.goalType === "business" &&
      affordability.monthlyNetCashFlow != null &&
      Number.isFinite(affordability.monthlyNetCashFlow)
    ) {
      affordabilityMath = {
        existingDti: null,
        scenarioDtiLow: null,
        scenarioDtiHigh: null,
        remainingMonthlyIncomeLow: null,
        remainingMonthlyIncomeHigh: null,
        remainingBusinessCashFlowLow: roundMoney(affordability.monthlyNetCashFlow - paymentHigh),
        remainingBusinessCashFlowHigh: roundMoney(affordability.monthlyNetCashFlow - paymentLow),
        affordabilityNote: `Selected-business sensitivity only: monthly net cash flow less APR-equivalent illustrative new loan payments. Existing debt treatment inside reported cash flow is not inferred. Source/provenance: ${affordability.provenance}. No DSCR or approval threshold is inferred.`,
      };
    }
  }

  return {
    tier,
    cashTotal: unknownCash ? null : roundMoney(knownCashSubtotal),
    knownCashSubtotal: roundMoney(knownCashSubtotal),
    revolvingLimitTotal: unknownRevolving ? null : roundMoney(knownRevolvingSubtotal),
    knownRevolvingSubtotal: roundMoney(knownRevolvingSubtotal),
    unknownAmountProducts,
    paymentLow,
    paymentHigh,
    knownPaymentLowSubtotal: roundMoney(knownPaymentLowSubtotal),
    knownPaymentHighSubtotal: roundMoney(knownPaymentHighSubtotal),
    unknownPaymentProducts,
    ...affordabilityMath,
    assumptions: [
      "Conservative, medium and expanded are staff-selected request scenarios, not probability bands or expected approvals.",
      "Only loan_cash amounts enter cash totals; card limits, credit lines and available card credit remain separate and are not drawn balances.",
      "APR-equivalent payment illustrations require current, complete marketed APR and term fields. Unknown inputs stay Unknown; actual payments require an offer.",
    ],
  };
}

export function sequencingNote(
  product: PlannerProduct,
  evaluation: MatchEvaluation,
  now = new Date(),
): string {
  const notes: string[] = [];
  if (evaluation.status !== "potential_match")
    notes.push(
      "Resolve failed or unknown documented conditions before considering an application; confirm repayment capacity separately.",
    );
  const pull = currentPlannerPull(product, now);
  if (pull === "unknown") notes.push("Credit-pull type is Unknown; sequencing is uncertain.");
  else if (pull === "hard")
    notes.push(
      "A hard pull is documented; staff ordering does not assume a timing advantage or approval outcome.",
    );
  else if (pull === "soft_prequal")
    notes.push(
      "Soft-pull pre-qualification is documented; later application pulls remain unknown unless separately cited.",
    );
  const membership = evaluation.conditions.filter((condition) =>
    ["min_membership_months", "min_existing_product_months", "requires_direct_deposit"].includes(
      condition.rule_key,
    ),
  );
  if (membership.some((condition) => condition.outcome === "unknown"))
    notes.push(
      "Membership, relationship or direct-deposit evidence is Unknown; confirm it before relying on this order.",
    );
  const bureaus = [
    ...new Set(
      evaluation.conditions
        .filter((condition) => ["min_score", "max_inquiries"].includes(condition.rule_key))
        .map((condition) => {
          const match =
            condition.label.match(/\((experian|equifax|transunion)/i) ??
            condition.label.match(/(experian|equifax|transunion)/i);
          return match?.[1]?.toLowerCase();
        })
        .filter(Boolean),
    ),
  ];
  if (bureaus.length)
    notes.push(
      `Cited bureau evidence: ${bureaus.join(", ")}. The lender's actual pull remains unconfirmed unless the product source states it.`,
    );
  if (!notes.length)
    notes.push("No documented sequencing factors are available; staff order is editorial only.");
  return notes.join(" ");
}

/** Compare the exact evidence used by a draft against the current product catalog. */
export function plannerProductReviewKey(product: PlannerProduct): string {
  return JSON.stringify([
    product.id,
    product.name,
    product.lender,
    product.product_type,
    product.amount_kind,
    product.published_min_amount,
    product.published_max_amount,
    product.source_verified_on,
    product.published_apr_min,
    product.published_apr_max,
    product.apr_source_url,
    product.apr_as_of,
    product.published_term_min_months,
    product.published_term_max_months,
    product.term_source_url,
    product.term_as_of,
    product.pull_type,
    product.pull_risk_source_url,
    product.pull_risk_verified_on,
    product.official_url,
  ]);
}

/** Local-only review fingerprint. Never persist or log it. */
export function plannerItemReviewKey(
  goalId: string,
  item: PlannerItemInput & { assumption: string },
  evaluation: MatchEvaluation,
  affordability: AffordabilityInput,
  now: Date,
): string {
  return JSON.stringify([
    goalId,
    plannerProductReviewKey(item.product),
    SCENARIO_TIERS.map((tier) => item.amounts[tier]),
    item.termMonths,
    item.assumption,
    evaluation.status,
    evaluation.score,
    evaluation.conditions.slice().sort((a, b) => a.rule_id.localeCompare(b.rule_id)),
    evaluation.summary,
    affordability,
    now.toISOString().slice(0, 10),
  ]);
}

export const PLANNER_DISCLAIMER =
  "Hypothetical staff planning only. Scenario amounts are not approvals, expected offers or cash guarantees. Card limits and available credit are not cash. APR-equivalent payment and DTI illustrations assume no separate fees; they are not actual lender quotes or guaranteed ranges and do not predict credit scores or lender decisions.";
