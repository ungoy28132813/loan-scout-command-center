import {
  REPEAT_POLICY,
  evaluateRepeatPolicy,
  isRepeatPolicy,
  validRepeatPolicy,
} from "./repeat-policy";
import {
  PROSPER_INQUIRY_VERSION,
  prosperInquiryCount,
  validProsperInquiryRule,
} from "./prosper-inquiries";
import {
  AMEX_PERSONAL_RULES,
  evaluateAmexPersonalRequirement,
  isAmexPersonalRule,
  validAmexPersonalRule,
} from "./amex-personal-requirements";
import {
  CITIZENS_GUARANTEE_SOURCE,
  CITIZENS_GUARANTEE_VERSION,
  citizensGuaranteeScopeKey,
} from "./citizens-guarantee";
import { evaluateSofiRequirement, isSofiRule, validSofiRule } from "./sofi-requirements";
import { conflictingRuleProducts } from "./lender-intelligence";
import {
  evaluateSbaForProfit,
  SBA_FOR_PROFIT_KEY,
  validSbaForProfitRule,
} from "./sba-express-program";
import {
  evaluateProsperHistory,
  PROSPER_HISTORY_KEY,
  PROSPER_HISTORY_VERSION,
} from "./prosper-history";

export type Bureau = "transunion" | "experian" | "equifax";
export type SourceTier = "verified_primary" | "secondary_source" | "observational";
export type Outcome = "pass" | "fail" | "unknown";
export type MatchStatus = "potential_match" | "needs_review" | "does_not_meet_published";
export type MatchMode = "strict" | "expanded";
export type ApplicationMode = "individual" | "joint" | "unknown";

export interface AnswerProvenance {
  status: string;
  verified: boolean;
  financial_source: string;
}

export interface Rule {
  id: string;
  product_id?: string;
  rule_key: string;
  bureau: string | null;
  score_model: string | null;
  lookback_months: number | null;
  threshold: number | null;
  text_threshold?: string | null;
  input_key?: string | null;
  application_mode?: "any" | "individual" | "joint" | null;
  requires_verified_facts?: boolean | null;
  source_tier: SourceTier;
  source_title: string;
  source_url: string;
  verified_on: string;
  effective_date?: string | null;
  stale_after_days: number;
}

export interface Facts {
  scores: { bureau: Bureau; model: string; value: number | null }[];
  bureau: Partial<Record<Bureau, Record<string, number | null>>>;
  /** Only server-attested current bureau populations; never a manually entered report field. */
  attestedOwnedUtilization?: Partial<Record<Bureau, number>>;
  answers: Record<string, number | null>;
  answerTexts?: Record<string, string | null>;
  answerMeta?: Record<string, AnswerProvenance>;
  applicationMode?: ApplicationMode;
  goalType?: "personal" | "business";
  criticalWarnings: string[];
}

export interface Condition {
  rule_id: string;
  rule_key: string;
  label: string;
  required: string;
  observed: string;
  outcome: Outcome;
  explanation: string;
  source_tier: SourceTier;
  source_title: string;
  source_url: string;
  verified_on: string;
  stale: boolean;
  input_key?: string;
}

export interface MatchEvaluation {
  status: MatchStatus;
  score: number | null;
  conditions: Condition[];
  improvement_steps: string[];
  summary: string;
  pricing_assumption: string;
}

export const ENGINE_VERSION = "2.15.0";
export const PRICING_ASSUMPTION =
  "Eligibility conditions do not infer individualized pricing. Marketed APR and amount ranges are product-level information only, not an offer or approval odds.";

const normalizeModel = (model: string) =>
  model
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^fico0([0-9])/, "fico$1");
export const sameScoreModel = (a: string, b: string) => normalizeModel(a) === normalizeModel(b);

export function isStale(verifiedOn: string, staleAfterDays: number, now = new Date()): boolean {
  const verified = new Date(`${verifiedOn}T00:00:00Z`).getTime();
  if (
    !Number.isFinite(verified) ||
    !Number.isFinite(now.getTime()) ||
    !Number.isSafeInteger(staleAfterDays) ||
    staleAfterDays <= 0 ||
    verified > now.getTime() ||
    new Date(verified).toISOString().slice(0, 10) !== verifiedOn
  )
    return true;
  return now.getTime() - verified > staleAfterDays * 86_400_000;
}

function base(
  r: Rule,
): Omit<Condition, "required" | "observed" | "outcome" | "explanation" | "label"> {
  return {
    rule_id: r.id,
    rule_key: r.rule_key,
    source_tier: r.source_tier,
    source_title: r.source_title,
    source_url: r.source_url,
    verified_on: r.verified_on,
    stale: isStale(r.verified_on, r.stale_after_days),
    ...(r.input_key ? { input_key: r.input_key } : {}),
  };
}

function unknown(
  r: Rule,
  label: string,
  required: string,
  observed: string,
  explanation: string,
): Condition {
  return { ...base(r), label, required, observed, outcome: "unknown", explanation };
}

function pass(
  r: Rule,
  label: string,
  required: string,
  observed: string,
  explanation: string,
): Condition {
  return { ...base(r), label, required, observed, outcome: "pass", explanation };
}

function fail(
  r: Rule,
  label: string,
  required: string,
  observed: string,
  explanation: string,
): Condition {
  return { ...base(r), label, required, observed, outcome: "fail", explanation };
}

function provenance(facts: Facts, key: string): AnswerProvenance {
  return (
    facts.answerMeta?.[key] ?? {
      status: "answered",
      verified: false,
      financial_source: "self_reported",
    }
  );
}

function provenanceLabel(meta: AnswerProvenance): string {
  const source = meta.financial_source.replaceAll("_", " ");
  return meta.verified ? `verified · ${source}` : `${source} · unverified`;
}

function numericInput(
  r: Rule,
  facts: Facts,
  defaultKey: string,
): { key: string; value: number | null; meta: AnswerProvenance } {
  const key = r.input_key ?? defaultKey;
  const value = facts.answers[key];
  const meta = provenance(facts, key);
  return {
    key,
    value:
      meta.status !== "answered" || value == null || !Number.isFinite(value) || value < 0
        ? null
        : value,
    meta,
  };
}

function textInput(
  r: Rule,
  facts: Facts,
  defaultKey: string,
): { key: string; value: string | null; meta: AnswerProvenance } {
  const key = r.input_key ?? defaultKey;
  const meta = provenance(facts, key);
  const value = meta.status === "answered" ? facts.answerTexts?.[key]?.trim() || null : null;
  return { key, value, meta };
}

function verificationUnknown(
  r: Rule,
  label: string,
  required: string,
  inputs: { key: string; meta: AnswerProvenance }[],
): Condition | null {
  if (!r.requires_verified_facts) return null;
  const unverified = inputs.filter((input) => !input.meta.verified);
  if (!unverified.length) return null;
  return unknown(
    r,
    label,
    required,
    "Self-reported or verification not recorded",
    `This documented condition requires staff-verified evidence for ${unverified.map((input) => input.key).join(" and ")}. It remains Unknown, not a pass or fail.`,
  );
}

const moneyRules = new Set([
  "min_annual_income",
  "min_annual_revenue",
  "min_average_monthly_deposits",
]);
const percentRules = new Set(["max_dti_pct", "max_utilization_pct", "min_owner_share_pct"]);
function formatValue(ruleKey: string, value: number): string {
  if (moneyRules.has(ruleKey)) return `$${value.toLocaleString()}`;
  if (percentRules.has(ruleKey)) return `${value}%`;
  return String(value);
}

function applicationModeUnknown(
  r: Rule,
  facts: Facts,
  label: string,
  required: string,
): Condition | null {
  const requiredMode = r.application_mode ?? "any";
  if (requiredMode === "any") return null;
  const actual = facts.applicationMode ?? "unknown";
  if (actual === requiredMode) return null;
  return unknown(
    r,
    label,
    `${required} · ${requiredMode} applications only`,
    actual === "unknown" ? "Application type unknown" : `${actual} application`,
    actual === "joint"
      ? "The cited rule does not establish this exact joint-application path. Joint applicability requires staff review and is never inferred from individual criteria."
      : `The rule is documented only for ${requiredMode} applications. Provide the matching application type or leave the condition Unknown.`,
  );
}

const numericAnswerRules: Record<
  string,
  { key: string; label: string; comparison: "min" | "max"; description: string }
> = {
  min_annual_income: {
    key: "annual_income",
    label: "Annual income",
    comparison: "min",
    description: "goal-specific annual income",
  },
  min_annual_revenue: {
    key: "annual_business_revenue",
    label: "Annual business revenue",
    comparison: "min",
    description: "selected business's annual revenue",
  },
  min_months_in_business: {
    key: "months_in_business",
    label: "Time in business",
    comparison: "min",
    description: "selected business's operating history",
  },
  min_existing_product_months: {
    key: "existing_product_months",
    label: "Qualifying existing product age",
    comparison: "min",
    description: "goal-specific existing product relationship",
  },
  min_membership_months: {
    key: "membership_months",
    label: "Credit union membership age",
    comparison: "min",
    description: "goal-specific membership history",
  },
  min_banking_history_months: {
    key: "banking_history_months",
    label: "Banking history",
    comparison: "min",
    description: "selected business's banking history",
  },
  min_average_monthly_deposits: {
    key: "average_monthly_deposits",
    label: "Average monthly deposits",
    comparison: "min",
    description: "selected business's deposit history",
  },
  min_owner_share_pct: {
    key: "owner_share_pct",
    label: "Owner share",
    comparison: "min",
    description: "selected business's ownership share",
  },
};

function bureauValue(r: Rule, facts: Facts, field: string): number | null {
  if (!["transunion", "experian", "equifax"].includes(r.bureau ?? "")) return null;
  const value = facts.bureau[r.bureau as Bureau]?.[field];
  return value == null || !Number.isFinite(value) || value < 0 ? null : value;
}

function evaluateDti(r: Rule, facts: Facts, stale: boolean): Condition {
  const label = "Debt-to-income ratio";
  const required = `≤ ${r.threshold}%`;
  const debt = numericInput(r, facts, "monthly_debt_payments");
  const income = numericInput({ ...r, input_key: null }, facts, "monthly_gross_income");
  if (debt.value == null || debt.value < 0 || income.value == null || income.value <= 0)
    return unknown(
      r,
      label,
      required,
      "Unknown",
      "Monthly debt payments and positive monthly gross income must both be known for this goal. Missing income is not zero.",
    );
  const blocked = verificationUnknown(r, label, required, [debt, income]);
  if (blocked) return blocked;
  const dti = (debt.value / income.value) * 100;
  if (!Number.isFinite(dti))
    return unknown(
      r,
      label,
      required,
      "Unknown",
      "Debt-to-income arithmetic is outside the supported numeric range.",
    );
  const observed = `${dti.toFixed(1)}% · ${provenanceLabel(debt.meta)} / ${provenanceLabel(income.meta)}`;
  const explanation =
    "Calculated as goal-specific monthly debt payments ÷ monthly gross income × 100. This definition does not assume a lender's undisclosed calculation.";
  if (stale)
    return unknown(
      r,
      label,
      required,
      observed,
      "The source is stale; recheck the lender document before relying on this calculated result.",
    );
  return dti <= r.threshold!
    ? pass(r, label, required, observed, explanation)
    : fail(r, label, required, observed, explanation);
}

function evaluateDirectDeposit(r: Rule, facts: Facts, stale: boolean): Condition {
  const label = "Direct deposit";
  const required = "Documented qualifying direct deposit";
  const input = textInput(r, facts, "direct_deposit");
  const numeric = numericInput(r, facts, "direct_deposit");
  const normalized =
    input.value?.toLowerCase() ??
    (numeric.value == null
      ? null
      : numeric.value === 1
        ? "yes"
        : numeric.value === 0
          ? "no"
          : null);
  if (
    (input.value &&
      numeric.value != null &&
      ((input.value.toLowerCase() === "yes" && numeric.value !== 1) ||
        (input.value.toLowerCase() === "no" && numeric.value !== 0))) ||
    (normalized !== "yes" && normalized !== "no")
  )
    return unknown(
      r,
      label,
      required,
      "Unknown",
      "Answer yes, no, or Skip for this exact goal. Missing direct-deposit evidence is not a denial.",
    );
  const blocked = verificationUnknown(r, label, required, [input]);
  if (blocked) return blocked;
  const observed = `${normalized === "yes" ? "Yes" : "No"} · ${provenanceLabel(input.meta)}`;
  if (stale)
    return unknown(
      r,
      label,
      required,
      observed,
      "The source is stale; recheck the direct-deposit requirement.",
    );
  return normalized === "yes"
    ? pass(
        r,
        label,
        required,
        observed,
        "Compared only with the documented direct-deposit condition for this product and channel.",
      )
    : fail(
        r,
        label,
        required,
        observed,
        "The supplied answer does not meet the documented direct-deposit condition; verify the actual deposit history with the lender.",
      );
}

function evaluateGuarantee(r: Rule, facts: Facts, stale: boolean): Condition {
  const label = "Personal guarantee readiness";
  const required = "Product-specific willingness to consider personal liability";
  if (
    !r.product_id ||
    r.input_key !== `guarantee_${r.product_id.replaceAll("-", "")}` ||
    !r.requires_verified_facts ||
    r.threshold !== 1
  )
    return unknown(
      r,
      label,
      required,
      "Unknown",
      "Product-specific guarantee scope is incomplete.",
    );
  const scopeKey = citizensGuaranteeScopeKey(r.product_id);
  if (scopeKey || r.source_url === CITIZENS_GUARANTEE_SOURCE) {
    const scopeMeta = scopeKey ? provenance(facts, scopeKey) : null;
    if (
      !scopeKey ||
      r.source_url !== CITIZENS_GUARANTEE_SOURCE ||
      r.text_threshold !== CITIZENS_GUARANTEE_VERSION ||
      r.source_tier !== "verified_primary" ||
      facts.goalType !== "business" ||
      scopeMeta?.status !== "answered" ||
      !scopeMeta.verified ||
      !["staff_entered", "document_backed"].includes(scopeMeta.financial_source) ||
      facts.answerTexts?.[scopeKey] !== "yes" ||
      facts.answers[scopeKey] != null
    )
      return unknown(
        r,
        label,
        required,
        "Unknown",
        "Staff must verify the exact Citizens disclosure applies to this account and credit limit (up to $50,000). No guarantee condition is inferred for another channel.",
      );
  }
  const input = textInput(r, facts, r.input_key);
  const value = input.value?.toLowerCase();
  if (input.meta.status !== "answered" || (value !== "yes" && value !== "no"))
    return unknown(
      r,
      label,
      required,
      "Unknown",
      "Confirm willingness for this specific product; this is not a signed guarantee.",
    );
  const blocked = verificationUnknown(r, label, required, [input]);
  if (blocked) return blocked;
  if (stale)
    return unknown(
      r,
      label,
      required,
      "Unknown",
      "The guarantee requirement needs a current source.",
    );
  const observed = value === "yes" ? "Willing to consider" : "Not willing";
  return value === "yes"
    ? unknown(
        r,
        label,
        required,
        observed,
        "Staff-confirmed willingness only. The actual signed guarantee and lender eligibility remain unverified.",
      )
    : fail(
        r,
        label,
        required,
        observed,
        "The applicant is not willing to consider the documented guarantee. Discuss other suitable products.",
      );
}

function evaluateAllowedStates(r: Rule, facts: Facts, stale: boolean): Condition {
  const label = "Location / residency";
  const allowed = (r.text_threshold ?? "")
    .split(",")
    .map((state) => state.trim().toUpperCase())
    .filter(Boolean);
  const required = allowed.length
    ? `Allowed: ${allowed.join(", ")}`
    : "Documented location requirement";
  const input = textInput(r, facts, "location_state");
  if (!input.value || !allowed.length)
    return unknown(
      r,
      label,
      required,
      input.value ?? "Unknown",
      "The goal or selected business location and the cited allowed-state list must both be known.",
    );
  const blocked = verificationUnknown(r, label, required, [input]);
  if (blocked) return blocked;
  const state = input.value.toUpperCase();
  const observed = `${state} · ${provenanceLabel(input.meta)}`;
  if (stale)
    return unknown(
      r,
      label,
      required,
      observed,
      "The location source is stale; recheck current product availability.",
    );
  return allowed.includes(state)
    ? pass(
        r,
        label,
        required,
        observed,
        "Exact state code matched against the cited list; no neighboring-state or nationwide availability is inferred.",
      )
    : fail(
        r,
        label,
        required,
        observed,
        "The supplied state is outside the cited list. Confirm current availability directly with the lender.",
      );
}

function evaluateRuleInternal(r: Rule, facts: Facts, now: Date): Condition {
  const stale = isStale(r.verified_on, r.stale_after_days, now);
  if (r.effective_date && new Date(`${r.effective_date}T00:00:00Z`).getTime() > now.getTime())
    return unknown(
      r,
      r.rule_key,
      String(r.text_threshold ?? r.threshold ?? "Documented requirement"),
      "Not evaluated",
      "This rule is not yet effective.",
    );

  const genericLabel = r.rule_key.replaceAll("_", " ");
  const modeBlock = applicationModeUnknown(
    r,
    facts,
    genericLabel,
    String(r.text_threshold ?? r.threshold ?? "Documented requirement"),
  );
  if (modeBlock) return modeBlock;

  if (r.rule_key === "min_score") {
    const label = `Credit score (${r.bureau}, ${r.score_model})`;
    const required = `≥ ${r.threshold}`;
    const matching = facts.scores.filter(
      (s) => s.bureau === r.bureau && sameScoreModel(s.model, r.score_model ?? ""),
    );
    const score = matching[0];
    if (
      !r.score_model?.trim() ||
      !score ||
      score.value == null ||
      !Number.isFinite(score.value) ||
      !Number.isInteger(score.value) ||
      score.value <= 0 ||
      matching.some((s) => s.value !== score.value)
    )
      return unknown(
        r,
        label,
        required,
        "Unknown",
        "No matching bureau + scoring model value. Other bureaus or models are never substituted.",
      );
    const observed = String(score.value);
    if (stale)
      return unknown(
        r,
        label,
        required,
        observed,
        "The source is stale; recheck before relying on it.",
      );
    return score.value >= r.threshold!
      ? pass(
          r,
          label,
          required,
          observed,
          "Exact bureau and model compared with the cited requirement.",
        )
      : fail(
          r,
          label,
          required,
          observed,
          "Observed score is below the documented threshold for this exact bureau and model.",
        );
  }

  if (r.rule_key === "max_inquiries") {
    const months = r.lookback_months ?? 6;
    const label = `Hard inquiries (${months} mo${r.bureau ? `, ${r.bureau}` : ""})`;
    const required = `≤ ${r.threshold}`;
    if (r.text_threshold === PROSPER_INQUIRY_VERSION) {
      const scopedLabel =
        "Prosper-confirmed credit bureau inquiries (6 months, duplicates excluded)";
      const count = prosperInquiryCount(r, facts, stale);
      if (count === null)
        return unknown(
          r,
          scopedLabel,
          required,
          "Unknown",
          "Requires a current document-backed count confirmed by Prosper for the individual Note Channel. Raw or independently deduplicated report counts cannot be substituted.",
        );
      return count <= r.threshold!
        ? pass(r, scopedLabel, required, String(count), "Compared the lender-confirmed count only.")
        : fail(
            r,
            scopedLabel,
            required,
            String(count),
            "The lender-confirmed count exceeds the published threshold; this is not a lender decision.",
          );
    }
    if (r.text_threshold === "deduplicated")
      return unknown(
        r,
        label,
        required,
        "Unknown",
        "The lender excludes duplicates. Its exact counting method is not established, so raw inquiry totals cannot satisfy or fail this criterion.",
      );
    const value = bureauValue(r, facts, `inquiries_${months}mo`);
    if (value == null || !Number.isInteger(value))
      return unknown(
        r,
        label,
        required,
        "Unknown",
        "The exact bureau and lookback window were not confirmed. Other bureaus or windows are not substituted.",
      );
    const observed = String(value);
    if (stale)
      return unknown(
        r,
        label,
        required,
        observed,
        "The source is stale; recheck before relying on it.",
      );
    return value <= r.threshold!
      ? pass(
          r,
          label,
          required,
          observed,
          "Bureau-specific dated inquiry window compared without assuming duplicates.",
        )
      : fail(
          r,
          label,
          required,
          observed,
          "Confirmed inquiries exceed the documented window threshold.",
        );
  }

  if (isRepeatPolicy(r.rule_key)) {
    const result = evaluateRepeatPolicy(r, facts, stale);
    return {
      ...base(r),
      label: REPEAT_POLICY[r.rule_key].label,
      required: "Published product-specific condition",
      observed: result.outcome === "unknown" ? "Unknown" : "Verified goal evidence",
      ...result,
    };
  }
  if (r.rule_key === SBA_FOR_PROFIT_KEY) {
    const result = evaluateSbaForProfit(r, facts, stale);
    return {
      ...base(r),
      label: "SBA Express program: for-profit borrowing business",
      required: "Verified for-profit applicant entity",
      observed: result.outcome === "unknown" ? "Unknown" : "Verified goal evidence",
      ...result,
    };
  }
  if (isAmexPersonalRule(r.rule_key)) {
    const result = evaluateAmexPersonalRequirement(r, facts, stale);
    return {
      ...base(r),
      label: AMEX_PERSONAL_RULES[r.rule_key].label,
      required:
        r.rule_key === "amex_personal_min_request"
          ? "≥ $3,500"
          : "Published product-specific requirement",
      observed: result.outcome === "unknown" ? "Unknown" : "Verified goal evidence",
      ...result,
    };
  }
  if (isSofiRule(r.rule_key)) {
    const result = evaluateSofiRequirement(r, facts, stale);
    return {
      ...base(r),
      label: r.rule_key.replaceAll("_", " "),
      required: "Published product-specific requirement",
      observed: result.outcome === "unknown" ? "Unknown" : "Verified goal evidence",
      ...result,
    };
  }
  if (r.rule_key === PROSPER_HISTORY_KEY) {
    const result = evaluateProsperHistory(r, facts, stale);
    const label = "Prosper prior-borrower and existing-loan conditions";
    const required = "Published individual Note Channel history requirements";
    const observed = result.outcome === "unknown" ? "Unknown" : "Verified history";
    return { ...base(r), label, required, observed, ...result };
  }
  if (r.rule_key === "max_dti_pct") return evaluateDti(r, facts, stale);
  if (r.rule_key === "requires_direct_deposit") return evaluateDirectDeposit(r, facts, stale);
  if (r.rule_key === "allowed_states") return evaluateAllowedStates(r, facts, stale);
  if (r.rule_key === "requires_personal_guarantee") return evaluateGuarantee(r, facts, stale);

  const numericConfig = numericAnswerRules[r.rule_key];
  if (numericConfig) {
    const { label, comparison, description } = numericConfig;
    const exclusive =
      r.rule_key === "min_annual_income" && r.text_threshold === "exclusive_minimum";
    const required = `${exclusive ? ">" : comparison === "min" ? "≥" : "≤"} ${formatValue(r.rule_key, r.threshold ?? 0)}`;
    const input = numericInput(r, facts, numericConfig.key);
    if (input.value == null || (r.rule_key === "min_owner_share_pct" && input.value > 100))
      return unknown(
        r,
        label,
        required,
        "Unknown",
        `The ${description} is unknown or skipped. It is not converted to zero.`,
      );
    const blocked = verificationUnknown(r, label, required, [input]);
    if (blocked) return blocked;
    const observed = `${formatValue(r.rule_key, input.value)} · ${provenanceLabel(input.meta)}`;
    if (stale)
      return unknown(
        r,
        label,
        required,
        observed,
        "The source is stale; recheck before relying on it.",
      );
    const passes = exclusive
      ? input.value > r.threshold!
      : comparison === "min"
        ? input.value >= r.threshold!
        : input.value <= r.threshold!;
    const explanation = `Compared with the ${description}; provenance is shown separately from the result.`;
    return passes
      ? pass(r, label, required, observed, explanation)
      : fail(r, label, required, observed, explanation);
  }

  const bureauRules: Record<string, { field: string; label: string; comparison: "min" | "max" }> = {
    min_open_tradelines: { field: "open_tradelines", label: "Open tradelines", comparison: "min" },
    min_months_since_bankruptcy: {
      field: "months_since_bankruptcy",
      label: "Months since bankruptcy",
      comparison: "min",
    },
    max_utilization_pct: {
      field: "utilization_pct",
      label: "Revolving utilization",
      comparison: "max",
    },
    max_delinquent_accounts: {
      field: "delinquent_accounts_count",
      label: "Currently delinquent accounts",
      comparison: "max",
    },
    max_collections: { field: "collections_count", label: "Collections", comparison: "max" },
    max_chargeoffs: { field: "chargeoffs_count", label: "Charge-offs", comparison: "max" },
  };
  if (r.rule_key === "max_late_payments") {
    const months = r.lookback_months ?? 24;
    bureauRules["max_late_payments"] = {
      field: `late_payments_${months}mo`,
      label: `Late payments (${months} mo)`,
      comparison: "max",
    };
  }
  if (r.rule_key === "max_utilization_pct" && r.text_threshold === "owned_open_revolving") {
    const label = `Attested owned open revolving utilization (${r.bureau ?? "unknown bureau"})`;
    const required = `≤ ${r.threshold}%`;
    const value = r.bureau ? facts.attestedOwnedUtilization?.[r.bureau as Bureau] : undefined;
    if (
      !r.requires_verified_facts ||
      r.source_tier !== "verified_primary" ||
      !["transunion", "experian", "equifax"].includes(r.bureau ?? "") ||
      value == null ||
      !Number.isFinite(value) ||
      value < 0 ||
      stale
    )
      return unknown(
        r,
        label,
        required,
        "Unknown",
        "The current exact bureau population must be independently attested and contain all owned open revolving balances and limits. Raw utilization is not substituted.",
      );
    const observed = `${value.toFixed(2)}%`;
    const explanation =
      "Exact attested report population; individual and joint open revolving accounts only. No lender approval inferred.";
    return value <= r.threshold!
      ? pass(r, label, required, observed, explanation)
      : fail(r, label, required, observed, explanation);
  }
  const bureauConfig = bureauRules[r.rule_key];
  if (bureauConfig) {
    const label = `${bureauConfig.label}${r.bureau ? ` (${r.bureau})` : ""}`;
    const required = `${bureauConfig.comparison === "min" ? "≥" : "≤"} ${formatValue(r.rule_key, r.threshold ?? 0)}`;
    const value = bureauValue(r, facts, bureauConfig.field);
    if (value == null || (r.rule_key !== "max_utilization_pct" && !Number.isInteger(value)))
      return unknown(
        r,
        label,
        required,
        "Unknown",
        "This exact bureau-specific field was not confirmed. Missing or ambiguous report rows are not treated as zero or removal.",
      );
    const observed = formatValue(r.rule_key, value);
    if (stale)
      return unknown(
        r,
        label,
        required,
        observed,
        "The source is stale; recheck before relying on it.",
      );
    const passes =
      bureauConfig.comparison === "min" ? value >= r.threshold! : value <= r.threshold!;
    const explanation =
      "Compared only with confirmed report evidence for the stated bureau and field.";
    return passes
      ? pass(r, label, required, observed, explanation)
      : fail(r, label, required, observed, explanation);
  }

  return unknown(
    r,
    r.rule_key,
    String(r.text_threshold ?? r.threshold ?? "Documented requirement"),
    "Not evaluated",
    "This rule type is not supported by the deterministic engine; it remains a review note.",
  );
}

export function evaluateRule(r: Rule, facts: Facts, now = new Date()): Condition {
  const stale = isStale(r.verified_on, r.stale_after_days, now);
  const invalidThreshold =
    !["allowed_states", "requires_direct_deposit"].includes(r.rule_key) &&
    (r.threshold == null ||
      !Number.isFinite(r.threshold) ||
      r.threshold < 0 ||
      (r.rule_key === "max_dti_pct" && r.threshold > 100));
  const invalidDiscreteThreshold =
    r.threshold != null &&
    [
      "min_score",
      "max_inquiries",
      "max_late_payments",
      "min_open_tradelines",
      "max_delinquent_accounts",
      "max_collections",
      "max_chargeoffs",
      "min_months_since_bankruptcy",
      "min_membership_months",
      "min_existing_product_months",
      "min_months_in_business",
      "min_banking_history_months",
    ].includes(r.rule_key) &&
    !Number.isSafeInteger(r.threshold);
  const invalidBureau =
    r.bureau != null && !["transunion", "experian", "equifax"].includes(r.bureau);
  const invalidWindow =
    ["max_inquiries", "max_late_payments"].includes(r.rule_key) &&
    (r.lookback_months == null || ![3, 6, 12, 24].includes(r.lookback_months));
  const invalidText =
    r.text_threshold != null &&
    r.rule_key !== "allowed_states" &&
    !(r.rule_key === "min_annual_income" && r.text_threshold === "exclusive_minimum") &&
    !(r.rule_key === "max_inquiries" && r.text_threshold === "deduplicated") &&
    !validProsperInquiryRule(r) &&
    !(r.rule_key === "max_utilization_pct" && r.text_threshold === "owned_open_revolving") &&
    !(r.rule_key === PROSPER_HISTORY_KEY && r.text_threshold === PROSPER_HISTORY_VERSION) &&
    !(isSofiRule(r.rule_key) && validSofiRule(r)) &&
    !(isAmexPersonalRule(r.rule_key) && validAmexPersonalRule(r)) &&
    !validRepeatPolicy(r) &&
    !validSbaForProfitRule(r) &&
    !(
      r.rule_key === "requires_personal_guarantee" &&
      r.text_threshold === CITIZENS_GUARANTEE_VERSION &&
      r.source_url === CITIZENS_GUARANTEE_SOURCE &&
      citizensGuaranteeScopeKey(r.product_id)
    );
  const invalidEffectiveDate =
    r.effective_date != null &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(r.effective_date) ||
      !Number.isFinite(Date.parse(r.effective_date)) ||
      new Date(r.effective_date).toISOString().slice(0, 10) !== r.effective_date);
  if (
    invalidThreshold ||
    invalidDiscreteThreshold ||
    invalidBureau ||
    invalidWindow ||
    invalidEffectiveDate ||
    invalidText
  )
    return {
      ...unknown(
        r,
        r.rule_key,
        "Documented requirement",
        "Unknown",
        "Rule configuration is incomplete or invalid; recheck the source.",
      ),
      stale,
    };
  return { ...evaluateRuleInternal(r, facts, now), stale };
}

function improvementForFailure(condition: Condition): string {
  switch (condition.rule_key) {
    case "min_score":
      return `Confirm the exact ${condition.label} requirement and pursue only accurate credit improvements. No score increase or approval is guaranteed.`;
    case "max_inquiries":
      return "Review the dated inquiry list for accuracy and consider the cited lookback before new applications; inquiry removal or score impact is not guaranteed.";
    case "max_dti_pct":
      return "Verify the goal's income and debt inputs, then review whether accurate debt reduction or documented income changes affect the defined ratio.";
    case "max_utilization_pct":
      return "Use the internal utilization planner to evaluate hypothetical paydowns; this is not a score prediction or funding guarantee.";
    case "min_existing_product_months":
      return "Document the actual qualifying product and its opening date; do not assume another banking relationship qualifies.";
    case "min_membership_months":
      return "Confirm actual membership start date and eligibility with the credit union; no membership age is inferred.";
    case "requires_personal_guarantee":
      return "Review personal liability with the applicant; do not treat a questionnaire as a legal guarantee.";
    case "requires_direct_deposit":
      return "Have staff verify the actual qualifying deposit history required by the cited product.";
    case "allowed_states":
      return "Confirm current location eligibility directly with the lender before applying.";
    case "max_late_payments":
    case "max_delinquent_accounts":
    case "max_collections":
    case "max_chargeoffs":
    case "min_months_since_bankruptcy":
      return "Review the underlying report entries and dispute only genuine inaccuracies; removal, score changes and approval are never guaranteed.";
    default:
      return `Review the documented ${condition.label.toLowerCase()} requirement and supply accurate supporting evidence. Meeting one condition does not guarantee approval.`;
  }
}

export function evaluateProduct(
  rules: Rule[],
  facts: Facts,
  mode: MatchMode,
  now = new Date(),
): MatchEvaluation {
  const applicable = rules.filter(
    (r) => mode === "expanded" || r.source_tier === "verified_primary",
  );
  const duplicateIds = new Set<string>();
  const seenIds = new Set<string>();
  for (const rule of applicable) {
    if (seenIds.has(rule.id)) duplicateIds.add(rule.id);
    seenIds.add(rule.id);
  }
  const conflicts = conflictingRuleProducts(
    applicable.map((r) => ({ ...r, product_id: r.product_id ?? "", approval_status: "active" })),
    now,
  );
  const conditions = applicable.map((r) => {
    const duplicate = duplicateIds.has(r.id);
    if (!duplicate && !conflicts.has(r.product_id ?? "")) return evaluateRule(r, facts, now);
    return {
      ...unknown(
        r,
        r.rule_key,
        "Documented requirement",
        "Unknown",
        duplicate
          ? "Duplicate rule identity; reconcile source versions before evaluating."
          : "Conflicting current requirements for this product; reconcile source versions before evaluating.",
      ),
      stale: isStale(r.verified_on, r.stale_after_days, now),
    };
  });
  const passes = conditions.filter((c) => c.outcome === "pass").length;
  const primaryCount = conditions.filter((c) => c.source_tier === "verified_primary").length;
  const primaryFails = conditions.filter(
    (c) => c.source_tier === "verified_primary" && c.outcome === "fail",
  ).length;
  const secondaryFails = conditions.filter(
    (c) => c.source_tier !== "verified_primary" && c.outcome === "fail",
  ).length;
  const unknowns = conditions.filter((c) => c.outcome === "unknown").length;
  const stale = conditions.some((c) => c.stale);
  const jointUnsupported =
    facts.applicationMode === "joint" &&
    applicable.length > 0 &&
    !applicable.some((rule) => rule.application_mode === "joint");

  let status: MatchStatus = "needs_review";
  if (!conditions.length) status = "needs_review";
  else if (
    !jointUnsupported &&
    facts.criticalWarnings.length === 0 &&
    primaryFails > 0 &&
    unknowns === 0 &&
    !stale
  )
    status = "does_not_meet_published";
  else if (
    !jointUnsupported &&
    primaryCount > 0 &&
    facts.criticalWarnings.length === 0 &&
    primaryFails === 0 &&
    secondaryFails === 0 &&
    unknowns === 0 &&
    !stale
  )
    status = "potential_match";

  const score =
    status !== "needs_review" && primaryCount > 0
      ? Math.round((passes / conditions.length) * 100)
      : null;
  const failureSteps = conditions.filter((c) => c.outcome === "fail").map(improvementForFailure);
  const unknownSteps = conditions
    .filter((c) => c.outcome === "unknown")
    .map((condition) =>
      condition.explanation.includes("requires staff-verified")
        ? `Have staff verify the evidence for ${condition.label.toLowerCase()}; self-reported data remains useful but cannot satisfy this specific condition.`
        : `Provide or review evidence for ${condition.label.toLowerCase()}, or leave it Unknown. Unknown is not a denial.`,
    );
  if (jointUnsupported)
    unknownSteps.push(
      "Joint application support is not documented for this exact product and channel. Keep the result Needs Review; do not substitute individual underwriting criteria.",
    );

  let summary: string;
  if (!conditions.length)
    summary =
      "No owner-approved rules in this mode. Needs Review — no suitability score or eligibility conclusion.";
  else if (jointUnsupported)
    summary =
      "Needs Review: joint applicability is not established by the cited rules. No suitability score is assigned.";
  else if (facts.criticalWarnings.length > 0)
    summary =
      "Needs Review: critical evidence warnings must be resolved before a definitive result; shown conditions are diagnostic only.";
  else if (status === "does_not_meet_published")
    summary =
      "At least one verified published requirement is not met and no required evidence is unknown. This is not a lender decision.";
  else if (status === "potential_match")
    summary =
      "All evaluated published conditions pass. Suitability only — not approval probability or a funding guarantee.";
  else
    summary = `${unknowns} unknown/stale condition(s), ${primaryFails} verified requirement failure(s), ${secondaryFails} secondary signal failure(s). Expanded secondary signals never automatically disqualify but always require review.`;

  return {
    status,
    score,
    conditions,
    improvement_steps: [...new Set([...failureSteps, ...unknownSteps])],
    summary,
    pricing_assumption: PRICING_ASSUMPTION,
  };
}

/** Minimal review metadata, deliberately excluding unapproved threshold values. */
export interface PendingResearchCandidate {
  id: string;
  product_id: string;
  review_status: string;
  evidence_status: string;
  representable: boolean;
}

/** Production catalog evaluation. Research status is not a guarantee of exhaustive private policy. */
export function evaluateCatalogProduct(
  product: { id: string; research_status: string | null },
  rules: Rule[],
  facts: Facts,
  mode: MatchMode,
  now = new Date(),
  research: readonly PendingResearchCandidate[] = [],
): MatchEvaluation {
  const evaluation = evaluateProduct(
    rules.filter((r) => r.product_id === product.id),
    facts,
    mode,
    now,
  );
  const pending = new Map(
    research
      .filter(
        (candidate) =>
          candidate.product_id === product.id &&
          candidate.review_status === "pending" &&
          candidate.evidence_status === "primary_source_pending_owner",
      )
      .map((candidate) => [candidate.id, candidate]),
  );
  const awaitingRuleReview = [...pending.values()].some((candidate) => candidate.representable);
  const incomplete = product.research_status !== "verified" || awaitingRuleReview;
  const knownFailure = evaluation.status === "does_not_meet_published";
  const result: MatchEvaluation = incomplete
    ? {
        ...evaluation,
        status: knownFailure ? "does_not_meet_published" : "needs_review",
        score: null,
        summary: knownFailure
          ? "A documented condition was not met; remaining product research is incomplete. This is not a lender decision."
          : `${evaluation.summary} Product underwriting research is incomplete; no overall suitability score is assigned.`,
        improvement_steps: [
          ...new Set([
            ...evaluation.improvement_steps,
            "Verify the remaining product and channel requirements before applying.",
          ]),
        ],
      }
    : evaluation;
  if (!pending.size) return result;
  return {
    ...result,
    summary: `${result.summary} ${pending.size} primary-source research item(s) await owner review for this exact product. Unapproved findings are not evaluated as rules.`,
    improvement_steps: [
      ...new Set([
        ...result.improvement_steps,
        "Review outstanding primary-source evidence for this exact product and channel before applying.",
      ]),
    ],
  };
}

/** A known requirement failure never outranks a review or potential match by pass percentage. */
export function compareMatchReadiness(a: MatchEvaluation, b: MatchEvaluation): number {
  const priority: Record<MatchStatus, number> = {
    potential_match: 0,
    needs_review: 1,
    does_not_meet_published: 2,
  };
  return priority[a.status] - priority[b.status] || (b.score ?? -1) - (a.score ?? -1);
}
