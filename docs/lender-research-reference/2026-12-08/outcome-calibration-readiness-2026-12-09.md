# Statistical outcome calibration readiness — 2026-12-09

Status: no verified production outcome cohort; no model candidate or release authorized.

## Evidence inventory

A read-only aggregate check of the connected application database found zero applications, application outcomes, uploaded credit reports, and evidence documents, and 238 underwriting research candidates. Research candidates are criteria/source-review records, not lender decisions. The public repository's community-card-outcomes.csv contains 22 self-reported records; community-card-outcomes-batch-2.csv contains 13. Combined row count is 35, not a deduplicated or representative application sample. These observations are not authenticated lender outcomes and must not be entered as production client application records.

The owner-provided historical report benchmark has ten user-labeled funded profiles; no independently verified lender/product/approval amount/decision date linkage or declined comparator set was supplied with those profiles. Keep private documents and client information out of this public repository. Existing portfolio data, existing credit limits, and approved-only datasets are contextual evidence, not an approval denominator.

## Existing implementation and next dependency

The current local candidate preparation tool is scripts/prepare-estimation-candidate.ts. The historical-cohort estimator requires a consistent exact product, channel, policy version, cohort version/key and amount kind, distinct applicant keys, a preapplication snapshot, ordered submission/decision timestamps and a chronological train/holdout split. Its existing minimums are 100 training and 50 holdout observations with at least ten approvals and ten denials in each. For the amount interval it also requires at least 50 approved amounts in training and 30 in holdout, complete approved amount labels, calibration gap <=0.10 and holdout interval coverage >=0.70. These are engineering minimums, not guarantees of statistical sufficiency. Do not weaken them to fit the current sample.

The highest-priority dependency is a permissioned, verified historical application-outcome export with both decisions and starting credit lines or loan principal, linked to the actual preapplication snapshot and lender/product/channel. For the ten existing profiles, collect decision notices or lender portal records and dates first; do not assume their credit report date precedes application. Distinguish approval, accepted offer and actual disbursement. Approval-only data can support separate descriptive amounts, not approval probability. Keep raw observations and identifiers outside GitHub. The existing candidate command can then be run privately, independently evaluated, and reviewed before release.

No application code, production database records, underwriting rules or released models changed in this checkpoint. Do not repeat general portfolio or community searches to close the missing verified-outcome dependency.
