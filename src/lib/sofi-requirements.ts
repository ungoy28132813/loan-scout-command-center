import type { Facts, Outcome, Rule } from "./match-engine";

export const SOFI_PERSONAL_ID = "88a93b69-7b1b-46bc-862d-0580079fe1f7";
export const SOFI_BUSINESS_ID = "a4a67bc0-332e-4272-8688-30298ea040bb";
export const SOFI_CRITERIA = "https://www.sofi.com/eligibility-criteria/";
export const SOFI_SUPPORT =
  "https://support.sofi.com/hc/en-us/articles/everything-you-need-to-know-about-small-business-loans";
export const SOFI_RULES = {
  sofi_personal_repeat_history: {
    product: SOFI_PERSONAL_ID,
    goal: "personal",
    prefix: "sofi_repeat",
    version: "sofi_personal_2025_12",
    threshold: 3,
    source: SOFI_CRITERIA,
  },
  sofi_personal_employment: {
    product: SOFI_PERSONAL_ID,
    goal: "personal",
    prefix: "sofi_employment",
    version: "sofi_personal_2025_12",
    threshold: 90,
    source: SOFI_CRITERIA,
  },
  sofi_business_bank_account: {
    product: SOFI_BUSINESS_ID,
    goal: "business",
    prefix: "sofi_bank",
    version: "sofi_business_2026_06",
    threshold: 1,
    source: SOFI_CRITERIA,
  },
  sofi_business_request_range: {
    product: SOFI_BUSINESS_ID,
    goal: "business",
    prefix: "sofi_request",
    version: "sofi_business_2026_06",
    threshold: 2500,
    source: SOFI_CRITERIA,
  },
  sofi_business_checking_history: {
    product: SOFI_BUSINESS_ID,
    goal: "business",
    prefix: "sofi_checking",
    version: "sofi_business_support",
    threshold: 3,
    source: SOFI_SUPPORT,
  },
} as const;
export type SofiRuleKey = keyof typeof SOFI_RULES;
export const isSofiRule = (key: string): key is SofiRuleKey => Object.hasOwn(SOFI_RULES, key);
export function sofiPrefix(key: SofiRuleKey) {
  const config = SOFI_RULES[key];
  return `${config.prefix}_${config.product.replaceAll("-", "")}`;
}

/** Minimal all-loan attestations, not account numbers or report-derived guesses. */
export function sofiFields(
  key: SofiRuleKey,
): readonly (readonly [string, string, "number" | "yes_no"])[] {
  switch (key) {
    case "sofi_personal_repeat_history":
      return [
        ["existing_count", "Number of existing SoFi personal loans", "number"],
        ["complete", "Have records for every existing SoFi personal loan been checked?", "yes_no"],
        ["minimum_payments", "Fewest payments made on any existing SoFi personal loan", "number"],
        [
          "all_latest_three_on_time",
          "Were the latest three payments on EVERY existing SoFi personal loan on time?",
          "yes_no",
        ],
      ];
    case "sofi_personal_employment":
      return [
        ["employed", "Currently employed?", "yes_no"],
        [
          "other_income_ruled_out",
          "Has SoFi assessed other income and confirmed it is insufficient?",
          "yes_no",
        ],
        ["offer", "Have an employment offer?", "yes_no"],
        ["start_days", "Days until the offered employment starts", "number"],
      ];
    case "sofi_business_bank_account":
      return [["present", "Does this business have a business banking account?", "yes_no"]];
    case "sofi_business_request_range":
      return [
        ["amount", "Actual requested business-loan principal ($)", "number"],
        [
          "scope_confirmed",
          "Has SoFi confirmed this offer and the applicable state amount range?",
          "yes_no",
        ],
      ];
    case "sofi_business_checking_history":
      return [["months", "Completed months of this business's checking-account history", "number"]];
  }
}

export function validSofiRule(r: Rule): boolean {
  if (!isSofiRule(r.rule_key) || r.rule_key === "sofi_business_checking_history") return false;
  const config = SOFI_RULES[r.rule_key];
  return (
    r.product_id === config.product &&
    r.input_key === sofiPrefix(r.rule_key) &&
    r.text_threshold === config.version &&
    r.threshold === config.threshold &&
    r.source_url === config.source &&
    r.source_tier === "verified_primary" &&
    r.requires_verified_facts === true &&
    r.application_mode === "individual" &&
    r.bureau === null &&
    r.score_model === null &&
    r.lookback_months === null
  );
}

export function evaluateSofiRequirement(
  r: Rule,
  f: Facts,
  stale: boolean,
): { outcome: Outcome; explanation: string } {
  const result = (outcome: Outcome, explanation: string) => ({ outcome, explanation });
  if (
    !isSofiRule(r.rule_key) ||
    !validSofiRule(r) ||
    stale ||
    f.applicationMode !== "individual" ||
    f.goalType !== SOFI_RULES[r.rule_key].goal
  )
    return result(
      "unknown",
      "Exact product, goal, individual application and current primary-source scope are required.",
    );
  const prefix = sofiPrefix(r.rule_key);
  const verified = (suffix: string) => {
    const meta = f.answerMeta?.[`${prefix}_${suffix}`];
    return (
      meta?.status === "answered" &&
      meta.verified === true &&
      ["staff_entered", "document_backed"].includes(meta.financial_source)
    );
  };
  const yesNo = (suffix: string) => {
    if (!verified(suffix)) return null;
    const key = `${prefix}_${suffix}`;
    if (f.answers[key] != null) return null;
    const value = f.answerTexts?.[key];
    return value === "yes" ? true : value === "no" ? false : null;
  };
  const number = (suffix: string) => {
    if (!verified(suffix)) return null;
    const key = `${prefix}_${suffix}`;
    const value = f.answers[key];
    return f.answerTexts?.[key] == null &&
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
      ? value
      : null;
  };
  const missing = () =>
    result(
      "unknown",
      "This condition requires staff-verified, complete product-specific evidence for this goal. Unknown is not a denial.",
    );
  switch (r.rule_key) {
    case "sofi_personal_repeat_history": {
      const count = number("existing_count");
      if (count === null) return missing();
      const min = number("minimum_payments");
      const timely = yesNo("all_latest_three_on_time");
      if (count === 0) {
        if (yesNo("complete") !== true || min !== null || timely !== null) return missing();
        return result(
          "pass",
          "Verified no existing SoFi personal loans: repeat-loan payment requirements are not applicable. No approval inferred.",
        );
      }
      if (yesNo("complete") !== true || min === null || (min < 3 && timely === true))
        return missing();
      if (min < 3)
        return result("fail", "At least one verified existing loan has fewer than three payments.");
      if (timely === null) return missing();
      return min >= 3 && timely
        ? result(
            "pass",
            "Every existing SoFi personal loan has at least three payments made and its latest three on time; staff verified the complete set.",
          )
        : result(
            "fail",
            "The complete verified existing-loan set does not meet the published three-payment/on-time condition. This is not a lender decision.",
          );
    }
    case "sofi_personal_employment": {
      const employed = yesNo("employed");
      const offer = yesNo("offer");
      const days = number("start_days");
      if (offer === false && days !== null) return missing();
      if (employed === true || (offer === true && days !== null && days <= 90))
        return result(
          "pass",
          "Verified current employment or an employment offer starting within 90 days meets this alternative condition only; no income minimum or approval inferred.",
        );
      if (
        employed === false &&
        (offer === false || (offer === true && days !== null && days > 90)) &&
        yesNo("other_income_ruled_out") === true
      )
        return result(
          "fail",
          "Verified employment and offer paths do not meet the condition, and SoFi has assessed other income as insufficient. This is not an applicant denial.",
        );
      return result(
        "unknown",
        "Sufficient other income is lender-discretionary. Unless an employment/offer path is verified or SoFi has ruled out other income, this remains Unknown; no minimum is invented.",
      );
    }
    case "sofi_business_bank_account": {
      const present = yesNo("present");
      return present === null
        ? missing()
        : result(
            present ? "pass" : "fail",
            "Verified account presence for this business only. June 2026 says business banking account, not a specific checking subtype. No credentials collected.",
          );
    }
    case "sofi_business_request_range": {
      const amount = number("amount");
      if (amount === null || amount === 0 || yesNo("scope_confirmed") !== true) return missing();
      return result(
        amount >= 2500 && amount <= 250000 ? "pass" : "fail",
        "Compared the verified actual request against the June 2026 published general amount envelope of $2,500–$250,000 only. State minima and actual offer terms may be stricter; no approval or repayment capacity inferred.",
      );
    }
    case "sofi_business_checking_history": {
      const months = number("months");
      return months === null
        ? missing()
        : result(
            months >= 3 ? "pass" : "fail",
            "Verified business checking history only, not general banking history. The candidate must remain blocked until its publication date is resolved by source review.",
          );
    }
  }
}

/** A different hypothetical request cannot inherit verified actual request evidence. */
export function forSofiRequestScenario(
  facts: Facts,
  productId: string,
  amounts: readonly (number | null)[],
): Facts {
  if (productId !== SOFI_BUSINESS_ID) return facts;
  const key = `${sofiPrefix("sofi_business_request_range")}_amount`;
  const actual = facts.answers[key];
  const present = amounts.filter((amount): amount is number => amount != null);
  if (present.length && actual != null && present.every((amount) => amount === actual))
    return facts;
  return { ...facts, answers: { ...facts.answers, [key]: null } };
}
