# Eight-priority policy conversion — 2026-11-30

This is a staff preparation and policy configuration change, not an automated credit decision. All eight priorities have scoped preparation instructions tied to the retained source row, product and URL. The conditional Truist illustration is local-only and not an approved amount.

## Enforcement candidates

Four exact dated primary-source conditions have new dedicated evaluators, verified goal questions, goal isolation and missing-input handling:
- Amex repeat personal loan: prior acceptance, at least 60 completed days after most recent agreement and new pre-approved offer; October 23, 2026 terms.
- Best Egg: resulting open-loan count at most two; second simultaneous loan standing and positive payment history confirmed by lender; November 21, 2025 help article.
- Best Egg: verifiable personal checking account for application, December 4, 2025 help article. No sensitive account or routing numbers collected.

Best Egg combined balance definition is not resolved by the dated page; do not turn it into a proposed-amount formula. Keep the current conflicting state list separate.

## Preparation, not underwriting rejection

- DCU membership: January 22, 2026 public membership disclosure applies before opening a loan. Do not reject an application based on existing membership.
- NIH FCU personal loan and line: retained undated funding-stage membership notes; the indexed official application page explicitly lists both products and states membership is required at disbursement, not application. Policy date remains unestablished; both stay advisory.
- First Citizens SBA Express: dated October 26, 2026 lender guidance says operation for one year is typical, not universal. Federal SOP 50 10 8.1 effective October 1, 2026 requires program-specific lender review including exceptions. Do not automate an applicant eligibility decision or infer ownership/citizenship rules.
- Truist Simple Business Loan: official undated Disclosure 1 describes 2 months gross revenue, 1 month for nonprofits and startups (<24 months), startup cap $25,000. The hypothetical arithmetic does not enforce approval, infer revenue, or replace product maximums/asset review.
- Navy Federal GO BIZ: older undated FAQ describes possible $5,000 cap for business membership under one year; the current public FAQ omits that condition. Current applicability remains unconfirmed. Never infer a mandatory cap or rejection.

## Database integration

The existing 28 rule-key allowlist cannot represent the four new types. The proposed SQL package defaults to isolated dry run. It adds four exact source/product/input/version scope checks, retains existing six-key constraints, compares RLS/ACL/trigger/owner approval function fingerprints and row counts, and runs 122 synthetic checks. The dry run completed without SQL error and subsequent live readback showed zero new permanent constraints, 24 active rules and 124 findings. The direct SQL connector warned about managed migration tracking even for temporary DDL.

**Prefer Lovable-managed schema changes, and reconcile the previous direct SQL migration with Lovable support before any additional permanent DDL.** No managed migration directory or journal edits. Do not apply a second unmanaged migration merely to get a green status. The exact package is saved in scripts/owner-schema-migrations/20261130-repeat-rule-keys.sql, with separate candidate staging and guarded rollback. Stage only after exact schema and deployed engine are verified; authenticated owner review remains required. Rollback refuses to delete evidence. No rule activation is implied by code or a dry run.

All eight priorities are accounted for, but not all are eligible for hard rules. No real applicant records, credentials or loan applications are used.
