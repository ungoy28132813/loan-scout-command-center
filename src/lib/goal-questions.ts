import { REPEAT_POLICY, isRepeatPolicy, repeatPolicyFields } from "./repeat-policy";
import {
  PROSPER_INQUIRY_PRODUCT,
  PROSPER_INQUIRY_INPUT,
  PROSPER_INQUIRY_CONFIRMED,
} from "./prosper-inquiries";
import {
  AMEX_PERSONAL_ID,
  AMEX_PERSONAL_RULES,
  amexPersonalInput,
  isAmexPersonalRule,
} from "./amex-personal-requirements";
import { citizensGuaranteeScopeKey } from "./citizens-guarantee";
import {
  FIRST_CITIZENS_EXPRESS_ID,
  SBA_FOR_PROFIT_INPUT,
  SBA_FOR_PROFIT_KEY,
} from "./sba-express-program";
import { isSofiRule, SOFI_RULES, sofiFields, sofiPrefix } from "./sofi-requirements";
import { historyFields, historyPrefix, PROSPER_HISTORY_KEY } from "./prosper-history";
import type { GoalType } from "@/lib/business-funding";

export type GoalQuestionKind = "number" | "text" | "application" | "yes_no";
export interface GoalRuleDefinition {
  rule_key: string;
  input_key: string | null;
  requires_verified_facts: boolean;
  product_id?: string;
  product_name?: string;
}
export interface GoalQuestion {
  key: string;
  label: string;
  help?: string;
  kind: GoalQuestionKind;
  verificationRequired: boolean;
  documentBackedRequired?: boolean;
  wholeNumber?: boolean;
}

const applicationQuestion: GoalQuestion = {
  key: "application_mode",
  label: "Application type for this goal",
  help: "Joint applications remain Needs Review unless a cited rule explicitly supports that exact joint path.",
  kind: "application",
  verificationRequired: false,
};

const defaultQuestions: Record<string, Omit<GoalQuestion, "verificationRequired">[]> = {
  min_annual_income: [
    { key: "annual_income", label: "Annual income for this goal", kind: "number" },
  ],
  max_dti_pct: [
    {
      key: "monthly_gross_income",
      label: "Monthly gross income used for this goal",
      kind: "number",
      help: "Before taxes. Skip if unknown; missing income is never zero.",
    },
    {
      key: "monthly_debt_payments",
      label: "Monthly debt payments used for this goal",
      kind: "number",
    },
  ],
  min_existing_product_months: [
    {
      key: "existing_product_months",
      label: "Qualifying existing product age (months)",
      kind: "number",
      help: "Use only the relationship named in the product's cited requirement.",
    },
  ],
  min_membership_months: [
    { key: "membership_months", label: "Credit union membership age (months)", kind: "number" },
  ],
  requires_direct_deposit: [
    {
      key: "direct_deposit",
      label: "Qualifying direct deposit for this goal",
      kind: "yes_no",
      help: "Self-reported answers remain unverified until staff review.",
    },
  ],
};

const profileManagedKeys = new Set([
  "min_annual_revenue",
  "min_months_in_business",
  "min_banking_history_months",
  "min_average_monthly_deposits",
  "min_owner_share_pct",
]);

function humanize(key: string): string {
  return key.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

/** Active cited rules determine conditional questions; every returned row supports Unknown/Skip in the UI. */
export function goalQuestions(goalType: GoalType, rules: GoalRuleDefinition[]): GoalQuestion[] {
  const questions = new Map<string, GoalQuestion>([[applicationQuestion.key, applicationQuestion]]);
  for (const rule of rules) {
    const customKey = rule.input_key;
    if (rule.rule_key === "max_inquiries" && customKey === PROSPER_INQUIRY_INPUT) {
      if (
        goalType === "personal" &&
        rule.product_id === PROSPER_INQUIRY_PRODUCT &&
        rule.requires_verified_facts
      ) {
        questions.set(PROSPER_INQUIRY_INPUT, {
          key: PROSPER_INQUIRY_INPUT,
          label: "Prosper-confirmed six-month inquiry count, duplicates excluded",
          kind: "number",
          help: "Enter only a current count documented by Prosper for the exact Note Channel application. Skip rather than counting report inquiries yourself.",
          verificationRequired: true,
          documentBackedRequired: true,
          wholeNumber: true,
        });
        questions.set(PROSPER_INQUIRY_CONFIRMED, {
          key: PROSPER_INQUIRY_CONFIRMED,
          label: "Is the count confirmed by Prosper for this exact goal and window?",
          kind: "yes_no",
          help: "Staff must verify the lender, channel, six-month period and duplicate exclusion. No applicant estimate.",
          verificationRequired: true,
        });
      }
      continue;
    }
    if (isRepeatPolicy(rule.rule_key)) {
      const c = REPEAT_POLICY[rule.rule_key];
      if (
        goalType === "personal" &&
        rule.product_id === c.product &&
        rule.requires_verified_facts &&
        customKey === c.input
      ) {
        for (const [suffix, label, kind] of repeatPolicyFields(rule.rule_key)) {
          const key = customKey + "_" + suffix;
          questions.set(key, {
            key,
            label,
            kind,
            help: "Use current lender-specific evidence for this exact goal. Skip if unknown or not applicable.",
            verificationRequired: true,
          });
        }
      }
      continue;
    }
    if (rule.rule_key === SBA_FOR_PROFIT_KEY) {
      if (
        goalType === "business" &&
        rule.product_id === FIRST_CITIZENS_EXPRESS_ID &&
        rule.requires_verified_facts &&
        customKey === SBA_FOR_PROFIT_INPUT
      ) {
        questions.set(customKey, {
          key: customKey,
          label: "Is the actual SBA Express borrowing entity a for-profit business?",
          kind: "yes_no",
          help: "Verify the applicant entity itself. A for-profit subsidiary can qualify even if its parent is nonprofit.",
          verificationRequired: true,
        });
      }
      continue;
    }
    if (isAmexPersonalRule(rule.rule_key)) {
      if (
        goalType === "personal" &&
        rule.product_id === AMEX_PERSONAL_ID &&
        rule.requires_verified_facts &&
        customKey === amexPersonalInput(rule.rule_key)
      ) {
        const config = AMEX_PERSONAL_RULES[rule.rule_key];
        questions.set(customKey, {
          key: customKey,
          label: config.label,
          kind: config.kind,
          help:
            rule.rule_key === "amex_personal_min_request"
              ? "Use the actual principal requested for this exact Amex offer, not a hypothetical funding target or estimated approved amount."
              : "Use current lender-specific evidence for this exact goal. For exposure, count the proposed new loan and do not assume an existing loan will be repaid.",
          verificationRequired: true,
        });
      }
      continue;
    }
    if (isSofiRule(rule.rule_key)) {
      const config = SOFI_RULES[rule.rule_key];
      if (
        rule.rule_key !== "sofi_business_checking_history" &&
        goalType === config.goal &&
        rule.product_id === config.product &&
        rule.product_name &&
        rule.requires_verified_facts &&
        customKey === sofiPrefix(rule.rule_key)
      ) {
        for (const [suffix, label, kind] of sofiFields(rule.rule_key)) {
          const key = `${customKey}_${suffix}`;
          questions.set(key, {
            key,
            label: `${rule.product_name}: ${label}`,
            kind,
            help: "Use verified evidence for this exact product and goal. Skip if unknown.",
            verificationRequired: true,
          });
        }
      }
      continue;
    }
    if (rule.rule_key === PROSPER_HISTORY_KEY) {
      if (
        goalType === "personal" &&
        rule.product_id === PROSPER_INQUIRY_PRODUCT &&
        rule.product_name &&
        rule.requires_verified_facts &&
        customKey === historyPrefix(rule.product_id)
      ) {
        for (const [suffix, label, kind] of historyFields) {
          const key = `${customKey}_${suffix}`;
          questions.set(key, {
            key,
            label: `${rule.product_name}: ${label}`,
            kind,
            help: "Use lender-specific records for this goal. Skip if unknown or not applicable.",
            verificationRequired: true,
          });
        }
      }
      continue;
    }
    if (
      rule.rule_key === "requires_personal_guarantee" &&
      (goalType !== "business" ||
        !rule.product_id ||
        !rule.product_name ||
        customKey !== `guarantee_${rule.product_id.replaceAll("-", "")}`)
    )
      continue;
    if (rule.rule_key === "requires_personal_guarantee" && rule.requires_verified_facts) {
      const scopeKey = citizensGuaranteeScopeKey(rule.product_id);
      if (scopeKey) {
        questions.set(scopeKey, {
          key: scopeKey,
          label: `${rule.product_name}: does the November 2026 Citizens disclosure apply?`,
          kind: "yes_no",
          help: "Verify the exact application channel and credit limit of $50,000 or less with lender documentation. A desired limit alone is insufficient. Skip if uncertain.",
          verificationRequired: true,
        });
      }
    }
    const definitions = customKey
      ? [
          {
            key: customKey,
            label:
              rule.rule_key === "requires_personal_guarantee"
                ? `Personal guarantee readiness: ${rule.product_name}`
                : `${humanize(customKey)} (product-specific, for this goal)`,
            kind:
              rule.rule_key === "allowed_states"
                ? ("text" as const)
                : ["requires_direct_deposit", "requires_personal_guarantee"].includes(rule.rule_key)
                  ? ("yes_no" as const)
                  : ("number" as const),
            help:
              rule.rule_key === "requires_personal_guarantee"
                ? "Willing to consider personal liability for this specific product? This answer is not legal consent or a signed guarantee."
                : "Answer only for this goal and the exact product requirement; never copy another business's value.",
          },
        ]
      : (defaultQuestions[rule.rule_key] ?? []);
    for (const definition of definitions) {
      const existing = questions.get(definition.key);
      questions.set(definition.key, {
        ...definition,
        verificationRequired: Boolean(
          existing?.verificationRequired || rule.requires_verified_facts,
        ),
      });
    }
    if (rule.rule_key === "allowed_states" && goalType === "personal" && !customKey) {
      const definition = {
        key: "location_state",
        label: "State of residence for this goal",
        kind: "text" as const,
        help: "Use the two-letter state code, or Skip.",
      };
      const existing = questions.get(definition.key);
      questions.set(definition.key, {
        ...definition,
        verificationRequired: Boolean(
          existing?.verificationRequired || rule.requires_verified_facts,
        ),
      });
    }
    if (profileManagedKeys.has(rule.rule_key) && !customKey) continue;
  }
  return [...questions.values()];
}
