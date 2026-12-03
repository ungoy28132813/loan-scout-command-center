import { describe, expect, it } from "vitest";
import {
  auditPendingPartialCriteria,
  hasActiveRuleInScope,
  isProsperPriorHistoryTransposition,
  partialCriterionActivationBlock,
  type ActiveRuleScope,
  type PartialCriterionCandidate,
} from "./partial-criterion-underwriting";
import { sourceActivationBlock, type SourceCandidate } from "./source-review-integrity";
import { evaluateCatalogProduct, evaluateRule, type Facts, type Rule } from "./match-engine";
import {
  coreCreditCompatibility,
  screenReportProducts,
  triMergeFacts,
} from "./report-only-screening";
import { storedCreditReference } from "./stored-credit-reference";
import { reportCreditProfile } from "./report-credit-profile";
import {
  PROSPER_HISTORY_KEY,
  PROSPER_HISTORY_SOURCE,
  PROSPER_HISTORY_VERSION,
  historyPrefix,
} from "./prosper-history";
import { PROSPER_INQUIRY_PRODUCT } from "./prosper-inquiries";

const now = new Date("2026-12-03T00:00:00Z");
const verifiedMeta = { status: "answered", verified: true, financial_source: "document_backed" };

function candidate(override: Partial<PartialCriterionCandidate> = {}): PartialCriterionCandidate {
  return {
    id: "cand-1",
    product_id: "11111111-1111-1111-1111-111111111111",
    seed_key: "synthetic-partial-v1",
    criterion: "Maximum debt-to-income ratio of 45%.",
    scope: "Exact synthetic product — individual direct channel only.",
    rule_key: "max_dti_pct",
    bureau: null,
    score_model: null,
    lookback_months: null,
    threshold: 45,
    input_key: null,
    text_threshold: null,
    application_mode: "individual",
    requires_verified_facts: true,
    representable: true,
    evidence_status: "primary_source_pending_owner",
    review_status: "pending",
    source_title: "Synthetic Official Product Disclosure",
    source_url: "https://example.com/product/terms",
    verified_on: "2026-11-30",
    effective_date: "2026-10-01",
    stale_after_days: 180,
    ...override,
  };
}

function makeRule(override: Partial<Rule>): Rule {
  return {
    id: "rule-1",
    product_id: "11111111-1111-1111-1111-111111111111",
    rule_key: "max_dti_pct",
    bureau: null,
    score_model: null,
    lookback_months: null,
    threshold: 45,
    input_key: null,
    text_threshold: null,
    application_mode: "individual",
    requires_verified_facts: true,
    source_tier: "verified_primary",
    source_title: "Synthetic Official Product Disclosure",
    source_url: "https://example.com/product/terms",
    verified_on: "2026-11-30",
    effective_date: "2026-10-01",
    stale_after_days: 180,
    ...override,
  };
}

const baseFacts: Facts = {
  scores: [],
  bureau: {},
  answers: {},
  answerTexts: {},
  answerMeta: {},
  applicationMode: "individual",
  goalType: "personal",
  criticalWarnings: [],
};

describe("independent partial-criterion activation workflow", () => {
  it("allows exact-product max_dti_pct, max_collections, and max_chargeoffs independently when other criteria are unknown", () => {
    const dti = candidate({ rule_key: "max_dti_pct", threshold: 45, bureau: null });
    const collections = candidate({
      id: "cand-2",
      seed_key: "synthetic-collections-v1",
      criterion: "No more than 0 collections on TransUnion.",
      rule_key: "max_collections",
      bureau: "transunion",
      threshold: 0,
    });
    const chargeoffs = candidate({
      id: "cand-3",
      seed_key: "synthetic-chargeoffs-v1",
      criterion: "No more than 0 charge-offs on Experian.",
      rule_key: "max_chargeoffs",
      bureau: "experian",
      threshold: 0,
    });

    expect(partialCriterionActivationBlock(dti, [], now)).toBeNull();
    expect(partialCriterionActivationBlock(collections, [], now)).toBeNull();
    expect(partialCriterionActivationBlock(chargeoffs, [], now)).toBeNull();
    expect(sourceActivationBlock(dti as SourceCandidate, now, [])).toBeNull();
    expect(sourceActivationBlock(collections as SourceCandidate, now, [])).toBeNull();
    expect(sourceActivationBlock(chargeoffs as SourceCandidate, now, [])).toBeNull();
  });

  it("evaluates an independent max_dti_pct rule while score, collections, and charge-offs are absent", () => {
    const product = {
      id: "11111111-1111-1111-1111-111111111111",
      research_status: "partially_verified",
    };
    const dtiRule = makeRule({ rule_key: "max_dti_pct", threshold: 45 });

    const passing = evaluateCatalogProduct(
      product,
      [dtiRule],
      {
        ...baseFacts,
        answers: { monthly_gross_income: 8000, monthly_debt_payments: 2400 },
        answerMeta: { monthly_gross_income: verifiedMeta, monthly_debt_payments: verifiedMeta },
      },
      "strict",
      now,
    );
    expect(passing.conditions).toHaveLength(1);
    expect(passing.conditions[0]?.outcome).toBe("pass");
    expect(passing.conditions[0]?.source_url).toBe("https://example.com/product/terms");
    expect(passing.status).toBe("needs_review");
    expect(passing.score).toBeNull();

    const failing = evaluateCatalogProduct(
      product,
      [dtiRule],
      {
        ...baseFacts,
        answers: { monthly_gross_income: 5000, monthly_debt_payments: 2500 },
        answerMeta: { monthly_gross_income: verifiedMeta, monthly_debt_payments: verifiedMeta },
      },
      "strict",
      now,
    );
    expect(failing.conditions[0]?.outcome).toBe("fail");
    expect(failing.status).toBe("does_not_meet_published");
    expect(failing.score).toBeNull();

    const missingIncome = evaluateCatalogProduct(
      product,
      [dtiRule],
      {
        ...baseFacts,
        answers: { monthly_gross_income: null, monthly_debt_payments: 1000 },
        answerMeta: { monthly_debt_payments: verifiedMeta },
      },
      "strict",
      now,
    );
    expect(missingIncome.conditions[0]?.outcome).toBe("unknown");
    expect(missingIncome.status).toBe("needs_review");

    expect(
      evaluateRule(makeRule({ rule_key: "max_dti_pct", threshold: 120 }), baseFacts, now).outcome,
    ).toBe("unknown");
  });

  it("evaluates independent max_collections and max_chargeoffs with other underwriting fields absent", () => {
    const product = {
      id: "22222222-2222-2222-2222-222222222222",
      product_type: "personal_loan",
      research_status: "partially_verified",
    };
    const collectionsRule = makeRule({
      id: "r-coll",
      product_id: product.id,
      rule_key: "max_collections",
      bureau: "transunion",
      threshold: 0,
      application_mode: "any",
      requires_verified_facts: false,
    });
    const chargeoffsRule = makeRule({
      id: "r-co",
      product_id: product.id,
      rule_key: "max_chargeoffs",
      bureau: "experian",
      threshold: 0,
      application_mode: "any",
      requires_verified_facts: false,
    });

    const onlyCollectionsFacts: Facts = {
      ...baseFacts,
      bureau: { transunion: { collections_count: 0 } },
    };
    const collResult = evaluateCatalogProduct(
      product,
      [collectionsRule],
      onlyCollectionsFacts,
      "strict",
      now,
    );
    expect(collResult.conditions[0]?.outcome).toBe("pass");
    expect(collResult.status).toBe("needs_review");
    expect(collResult.score).toBeNull();

    // Never substitute another bureau's collections count when TransUnion is missing.
    const wrongBureau = evaluateCatalogProduct(
      product,
      [collectionsRule],
      { ...baseFacts, bureau: { experian: { collections_count: 0 } } },
      "strict",
      now,
    );
    expect(wrongBureau.conditions[0]?.outcome).toBe("unknown");

    // Report-only screening evaluates independent charge-offs while leaving score and collections undocumented.
    const report = {
      id: "rep-1",
      report_date: "2026-11-28",
      created_at: "2026-11-28",
      extraction_status: "verified",
      report_type: "tri_merge",
    };
    const facts = triMergeFacts(
      report,
      [
        {
          report_id: "rep-1",
          bureau: "experian",
          field_key: "chargeoffs_count",
          score_model: null,
          value: 0,
          status: "verified",
          needs_review: false,
        },
      ],
      {},
      now,
    );
    const screened = screenReportProducts(
      [product],
      [chargeoffsRule],
      facts,
      now,
      [],
      "individual",
    );
    const core = coreCreditCompatibility(screened[0]!.compatibility);
    expect(core.met).toEqual(["Charge-offs"]);
    expect(core.notDocumented).toEqual(["Credit score", "Collections"]);
    expect(core.group).toBe(0);
  });
});

describe("source-specific missing-threshold, non-transposition, and duplicate guards", () => {
  it("never infers numerical cutoffs when sources only say DTI or delinquency is considered", () => {
    const nfcuDtiNote = candidate({
      seed_key: "nfcu-gorewards-prequal-dti",
      criterion:
        "Member prequalification does not affect score; DTI also considered at application.",
      scope: "GO REWARDS card, prequalification distinct from application.",
      rule_key: null,
      threshold: null,
      representable: false,
      source_url: "https://www.navyfederal.org/loans-cards/credit-cards/go-rewards.html",
    });
    const truistDtiNote = candidate({
      seed_key: "truist-personal-credit-factors-20261130",
      criterion: "Personal loan terms are subject to underwriting including DTI and FICO scores.",
      scope: "General Truist personal loan and line guidance.",
      rule_key: null,
      threshold: null,
      representable: false,
      source_url: "https://www.truist.com/loans",
    });
    const happyMoneyIdeal = candidate({
      seed_key: "happymoney-active-delinquency-reference-20261130",
      criterion:
        "Current lender page describes zero current delinquencies as ideal and recommends resolving them before application; it evaluates multiple credit factors.",
      scope: "Happy Money consumer application guidance.",
      rule_key: null,
      threshold: null,
      representable: false,
      source_url: "https://happymoney.com/getting-approved",
    });
    const forgedQualitativeDti = candidate({
      criterion: "DTI also considered at application.",
      rule_key: "max_dti_pct",
      threshold: 45,
      representable: true,
    });
    const missingThresholdDti = candidate({
      rule_key: "max_dti_pct",
      threshold: null,
      representable: true,
    });
    const secondaryDti = candidate({
      seed_key: "happymoney-2026-secondary-dti-history",
      criterion: "A dated third-party review reports a maximum DTI of 55% including housing.",
      rule_key: "max_dti_pct",
      threshold: 55,
      evidence_status: "secondary_source_pending_owner",
      source_url: "https://www.nerdwallet.com/personal-loans/reviews/happy-money-personal-loans",
    });
    const missingBureauCollections = candidate({
      criterion: "Maximum 0 collections.",
      rule_key: "max_collections",
      bureau: null,
      threshold: 0,
      representable: true,
    });

    expect(sourceActivationBlock(nfcuDtiNote as SourceCandidate, now)).not.toBeNull();
    expect(sourceActivationBlock(truistDtiNote as SourceCandidate, now)).not.toBeNull();
    expect(sourceActivationBlock(happyMoneyIdeal as SourceCandidate, now)).not.toBeNull();
    expect(partialCriterionActivationBlock(forgedQualitativeDti, [], now)).toContain(
      "qualitatively",
    );
    expect(partialCriterionActivationBlock(missingThresholdDti, [], now)).toContain(
      "numerical threshold",
    );
    expect(partialCriterionActivationBlock(secondaryDti, [], now)).toContain("primary evidence");
    expect(partialCriterionActivationBlock(missingBureauCollections, [], now)).toContain(
      "Exact credit bureau",
    );

    const profiles = reportCreditProfile(baseFacts);
    expect(storedCreditReference(nfcuDtiNote, profiles, now)).toBeNull();
    expect(storedCreditReference(truistDtiNote, profiles, now)).toBeNull();
    expect(storedCreditReference(happyMoneyIdeal, profiles, now)).toBeNull();
  });

  it("blocks transposing Prosper prior marketplace charge-offs into a general credit-report max_chargeoffs rule", () => {
    const transposed = candidate({
      product_id: PROSPER_INQUIRY_PRODUCT,
      seed_key: "prosper-2026-note-prior-borrower",
      criterion:
        "Returning borrowers must have no prior Prosper loan charge-offs and no Prosper loan delinquency exceeding 15 days during the preceding 12 months.",
      scope: "Individual Note Channel returning borrowers.",
      rule_key: "max_chargeoffs",
      bureau: "transunion",
      threshold: 0,
      source_url: PROSPER_HISTORY_SOURCE,
    });
    expect(isProsperPriorHistoryTransposition(transposed)).toBe(true);
    expect(partialCriterionActivationBlock(transposed, [], now)).toContain(
      "Prosper prior marketplace loan history",
    );
    expect(sourceActivationBlock(transposed as SourceCandidate, now)).toContain(
      "Prosper prior marketplace loan history",
    );

    // Active prosper_note_history evaluates Prosper loan history only, never report-wide charge-offs.
    const prefix = historyPrefix(PROSPER_INQUIRY_PRODUCT);
    const prosperHistoryRule = makeRule({
      id: "prosper-hist",
      product_id: PROSPER_INQUIRY_PRODUCT,
      rule_key: PROSPER_HISTORY_KEY,
      threshold: 1,
      text_threshold: PROSPER_HISTORY_VERSION,
      input_key: prefix,
      source_url: PROSPER_HISTORY_SOURCE,
    });
    const firstTimeWithReportChargeoffs: Facts = {
      ...baseFacts,
      bureau: { transunion: { chargeoffs_count: 3 } },
      answers: { [`${prefix}_outstanding_count`]: 0 },
      answerTexts: { [`${prefix}_prior`]: "no" },
      answerMeta: {
        [`${prefix}_prior`]: verifiedMeta,
        [`${prefix}_outstanding_count`]: verifiedMeta,
      },
    };
    expect(evaluateRule(prosperHistoryRule, firstTimeWithReportChargeoffs, now).outcome).toBe(
      "pass",
    );

    const screened = screenReportProducts(
      [{ id: PROSPER_INQUIRY_PRODUCT, product_type: "personal_loan", research_status: "verified" }],
      [prosperHistoryRule],
      firstTimeWithReportChargeoffs,
      now,
      [],
      "individual",
    );
    expect(coreCreditCompatibility(screened[0]!.compatibility).notDocumented).toContain(
      "Charge-offs",
    );
  });

  it("prevents duplicate activation of an existing active rule while allowing distinct products or bureaus", () => {
    const existingActive: ActiveRuleScope[] = [
      {
        product_id: PROSPER_INQUIRY_PRODUCT,
        rule_key: "max_dti_pct",
        bureau: null,
        score_model: null,
        lookback_months: null,
        application_mode: "individual",
        input_key: null,
        approval_status: "active",
      },
    ];
    const duplicateProsperDti = candidate({
      product_id: PROSPER_INQUIRY_PRODUCT,
      seed_key: "prosper-dup-dti",
      criterion: "Debt-to-income ratio at or below 50%.",
      rule_key: "max_dti_pct",
      threshold: 50,
      application_mode: "individual",
    });
    const otherProductDti = candidate({
      product_id: "33333333-3333-3333-3333-333333333333",
      seed_key: "other-product-dti",
      criterion: "Debt-to-income ratio at or below 40%.",
      rule_key: "max_dti_pct",
      threshold: 40,
      application_mode: "individual",
    });

    expect(hasActiveRuleInScope(duplicateProsperDti, existingActive)).toBe(true);
    expect(partialCriterionActivationBlock(duplicateProsperDti, existingActive, now)).toContain(
      "already exists",
    );
    expect(partialCriterionActivationBlock(otherProductDti, existingActive, now)).toBeNull();

    const audit = auditPendingPartialCriteria(
      [
        duplicateProsperDti,
        otherProductDti,
        candidate({
          id: "note-1",
          seed_key: "nfcu-gorewards-prequal-dti",
          criterion:
            "Member prequalification does not affect score; DTI also considered at application.",
          rule_key: null,
          threshold: null,
          representable: false,
        }),
        candidate({
          id: "other-1",
          seed_key: "wf-businessline-typical-fico",
          criterion: "Typical guarantor FICO score is 680 or more.",
          rule_key: null,
          threshold: null,
          representable: false,
        }),
      ],
      existingActive,
      now,
    );
    expect(audit.eligible.map((item) => item.seed_key)).toEqual(["other-product-dti"]);
    expect(audit.blockedDuplicates.map((item) => item.seed_key)).toEqual(["prosper-dup-dti"]);
    expect(audit.preservedNotes.map((item) => item.seed_key)).toEqual([
      "nfcu-gorewards-prequal-dti",
    ]);
    expect(audit.otherPending.map((item) => item.seed_key)).toEqual([
      "wf-businessline-typical-fico",
    ]);
  });
});
