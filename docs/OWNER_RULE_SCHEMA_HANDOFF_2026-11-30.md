# Owner rule activation: schema handoff

This is a proposal for the Lovable-managed database change, not an applied migration or active lender policy. Do not edit migration files manually. Preserve owner authentication, RLS, audit attribution and the existing review RPC.

## One schema change enables two additional products

Extend the existing allowed rule-key constraints in both lender_rules and source_review_candidates to admit the six exact keys below. Add equivalent scope constraints to the existing Prosper history scope checks. A representable candidate or active primary rule must match its exact product, source URL, threshold, version, input key, individual mode, verified-facts requirement, and null bureau/model/lookback. Reject mismatches. Preserve all existing rules, indexes, RLS and review procedures. Do not enable SoFi checking history until its source is resolved.

| Product | Rule key | Threshold | Version |
|---|---|---:|---|
| SoFi Personal Loan | sofi_personal_repeat_history | 3 | sofi_personal_2025_12 |
| SoFi Personal Loan | sofi_personal_employment | 90 | sofi_personal_2025_12 |
| SoFi Small Business Loan | sofi_business_bank_account | 1 | sofi_business_2026_06 |
| Amex Personal Loans | amex_personal_active_card | 1 | amex_personal_2026_10_23 |
| Amex Personal Loans | amex_personal_offer | 1 | amex_personal_2026_10_23 |
| Amex Personal Loans | amex_personal_combined_exposure | 2 | amex_personal_2026_10_23 |

Exact identifiers, input keys and source URLs are in src/lib/sofi-requirements.ts and src/lib/amex-personal-requirements.ts. SoFi code is already merged; Amex code must pass CI and be merged. Regenerate database types through Lovable. Do not silently recast these predicates as unrelated numeric rule types.

After the managed schema change, stage superseding pending candidates from the retained source notes for owner approval, preserving the prior reviewed records. Use new unique seed keys. Keep the Amex 60-day repeat-application restriction, request amount and purpose as notes pending their own exact evaluator. The Amex combined count includes the proposed new loan and may not assume any payoff. No automatic applicant approval or denial.

The owner batch interface can submit individually selected candidates through the existing owner-only RPC. It must not activate notes or stale candidates, and must report partial failures. Actual live coverage is determined only by active rules and their distinct products.
