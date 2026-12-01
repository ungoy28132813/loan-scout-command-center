# Coverage expansion: two-candidate managed release package

Production build e34ac7e2a68511505dffd844f02b887ef1d0bac0 was independently verified on the public sign-in page on December 1, 2026. Engine support for both the American Express requested-principal floor and First Citizens SBA Express borrowing-entity condition is deployed. Neither rule is active.

This package combines the exact new keys, retaining the original validated allowlist expression and all preexisting scope constraints. It is a managed migration candidate, not a migration applied to production.

1. Reconcile the 48/56 recorded journal state through the official managed mechanism. Do not manually edit the journal.
2. Recheck the exact retained primary sources, currently November 30 (Amex) and December 1 (SBA). The Amex source did not load in the latest web retrieval; the previous retained verification is not replaced by a claim of successful new retrieval. The 2026 CFR section and October 26 First Citizens program description were retrieved again.
3. Apply the tested scoped-key change through the managed migration mechanism, then the tested source-review transaction safeguard. Verify exact schema and ACLs.
4. Stage the two precise source candidates through the managed source-staging process. The separate candidate script preserves original notes, validates the staged rows, is idempotent before review, and never creates active rules. Owner review remains authoritative.
5. Verify the product-specific questionnaire, review workflow and synthetic authenticated outcomes. Read back the actual production approved active rules.

CI uses a network-isolated synthetic PostgreSQL 17 database, existing schema-only fixture, synthetic retained notes and synthetic authorization identities. Tests cover scope rejection in both candidate and rule tables, exact staging, duplicate staging, and owner-only review. This is not authenticated production testing.

The SBA check is program eligibility rather than private lender credit underwriting. If activated, it would add one distinct lender (9/24, 37.5%) under the existing metric of at least one approved active product condition. The Amex rule adds no distinct lender. No pending rule or code-only evaluator is counted toward 70%.

Other target leads remain unapproved: Navy Federal's 90-day and three-card policy, Chase's $100k revenue and management criteria, Happy Money's reapplication/score claims, KeyBank online relationship, and Truist's revenue cap are published but lack a qualifying dated exact policy in the retrieved evidence. DCU and NIH FCU membership language concerns opening or disbursement, not a proprietary underwriting cutoff. Do not change the metric to include advisory steps.
