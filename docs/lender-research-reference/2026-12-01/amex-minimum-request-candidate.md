# Amex personal-loan minimum request candidate (2026-12-01)

Status: engine candidate, not staged or activated. The live retained source row is `amex_personal_20261023_min_request`, product `29086b08-f3dc-48b9-ba73-d2cf28a8dc9b`.

- Source: https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/
- Locator: Fund Disbursement
- Source excerpt retained: requested loan amount must be at least $3,500
- Version: Last modified 2026-10-23; effective date not stated
- Recorded check: 2026-11-30; original note review window 180 days
- Scope: individual Amex Personal Loans, exact offer-specific requested principal; no approval, score, funding prediction, or transfer to other products.

## Proposed exact candidate configuration

| Field | Value |
|---|---|
| rule_key | amex_personal_min_request |
| product_id | 29086b08-f3dc-48b9-ba73-d2cf28a8dc9b |
| threshold | 3500 |
| text_threshold | amex_personal_2026_10_23 |
| input_key | amex_personal_min_request_29086b08f3dc48b9ba73d2cf28a8dc9b |
| application_mode | individual |
| requires_verified_facts | true |
| bureau / score_model / lookback_months | null |
| source tier | verified_primary after owner review |
| candidate review | pending; no automatic activation |
| candidate seed | amex_personal_20261023_min_request-engine-v1 |

## Release gates

1. Exact-head CI, combined engine release, and Lovable synchronization.
2. Reconcile managed migration history and confirm current rule/source check constraints. Live schema currently has validated scoped and repeat constraints; do not execute unmanaged DDL.
3. Managed migration must add the rule key to both allowlists and enforce exact product, input key, source, version, threshold, mode, null bureau/model/window and verified-facts requirement. Preserve all existing constraints, RLS and owner-review RPC. No broad constraint relaxation.
4. Isolated synthetic tests must accept only exact configuration; reject wrong source, product, amount, mode, key, version, tier, scope, or missing verification. Check existing rule/source counts and security metadata.
5. Stage a new representable candidate only if the original source record matches the exact date, product, URL, scope and review status, with a fresh source review. Existing historical note remains unchanged. Owner review must use the established RPC.
6. Verify authenticated production engine and questionnaire before any rule activation. Report-only evidence cannot satisfy this request-specific condition. The funding planner suppresses a verified actual request when any hypothetical request differs.

The new condition is deliberately not represented as an approval score or applicant-specific funding estimate. It does not expand the number of products with active rules until the managed schema and owner review gates are met.
