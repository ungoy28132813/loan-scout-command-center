# Catalog preparation coverage checkpoint — 2026-12-01

## Observed state

- Live product catalog: 63 products.
- 164 source-review records, including 77 pending records; none of the pending records were representable as active rules at the preceding readback.
- 28 active rules across 12 products. Existing Citizens scoped guarantee, Prosper positive income and lender-confirmed inquiry criteria are already active; do not duplicate them.
- PR #71 (source freshness) and PR #72 (version-bound preparation) passed CI, merged and synchronized to Lovable. PR #74 (application evidence reporting) passed CI, merged and synchronized. Main and Lovable commit observed: 28f37e63a82f6e62a6d730c75046fa020fa92030.

## Candidate preparation release (this branch)

The expanded registry contains 72 preparation actions across 62 products. All 72 entries were reconciled against live stored primary-source notes on exact seed, product, URL and version; no mismatches or records outside their recorded review window were observed on December 1. Wells Fargo Personal Loan is the only product without a version-bound preparation note; its existing 12-month qualifying-product relationship rule remains active. No version is fabricated for the legacy note.

Preparation is advisory and grouped by program review, request planning, application, funding and servicing. Missing or changed versions, duplicate records, and stale/future-effective sources suppress the action. Undated sources are confirmation-only, and offer/pricing/servicing conditions are not hard eligibility rules.

Initial PR #73 CI: 527 synthetic tests passed; six formatting errors were corrected. Exact-head rerun and merge/sync remain separate gates. PR #75 independently improves application destination provenance; only two products currently have stored application URLs with complete source metadata. No additional active rule or client outcome was created by this work.

## Resume without repeating

1. Verify exact-head CI and reconcile any main-branch drift before merging preparation and destination changes.
2. Confirm Lovable source SHA separately from production release and authenticated smoke tests.
3. Convert research into enforceable criteria only where dated, exact product/channel scope and verified facts support the rule; use the existing owner-review workflow.
4. Preserve the managed migration-history reconciliation gate; do not apply unmanaged DDL.
5. Maintain the distinction between research coverage, advisory preparation coverage and active-rule coverage.

Counts and source metadata only; no private applicant data, credentials or real loan applications.
