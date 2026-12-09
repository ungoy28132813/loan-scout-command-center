# Borrower-profile calibration research — 2026-12-08

## Coverage and boundaries

See borrower-profile-calibration-ledger.json for the exact 63 catalog product IDs and retained public evidence. There are 24 lender identities, including My Apex Card without a product. Five products/programs have scope-limited profiles or amounts; one Note Channel row has a related marketplace aggregate; four credit card products have issuer-portfolio context only; 53 lack an established borrower profile from this pass. Do not treat these classes as equivalent. All predictions remain unauthorized by this research alone.

## Data acquisition sources

- SBA 7(a)/504 FOIA loan-level data: https://data.sba.gov/dataset/7a-504-foia. Match exact legal lender, program, origination time and revolving/term status. First Citizens FY2026 SBA Express result in dated secondary analysis is 81 noncancelled records, $350,000 median. Independently reproduce from raw data before treating it as a validated amount distribution. Assigned bank field may differ from original lender. Never carry an SBA Express amount to a conventional product; M&T Business Access expressly excludes SBA-guaranteed credit.
- FFIEC 2025 institution-level CRA disclosure reports: https://www.ffiec.gov/data/cra/data-products?source=govdelivery. Loan counts/dollars by size category, geography and business revenue. Institution/category aggregates only, not exact product, applicant score, denied applications or starting card limits.
- Federal Reserve small business lending survey: https://www.kansascityfed.org/surveys/small-business-lending-survey/ and 2026 employer firms report https://www.fedsmallbusiness.org/survey/2026-report-on-employer-firms. Market/contextual data, not exact lender.
- CFPB May 1 2026 final rule extends Section 1071 compliance date to January 1 2028: https://www.consumerfinance.gov/1071-rule/. Do not imply the revised public reporting dataset is already available.
- NCUA June 2026 call report releases: https://ncua.gov/newsroom/press-release/2026/ncua-releases-second-quarter-2026-credit-union-system-performance-data. Institutional outstanding balances and counts, not product-specific approvals or initial limits.
- Credible marketplace dataset disclosure: https://www.credible.com/personal-loan/personal-loan-statistics. Marketplace claims access to lender-level loan amount, score, approval rate and other data. Request dated aggregates and definitions, including whether "approval" means prequalified, offered, final approved or funded; do not treat market-wide closed loans as an exact lender population.
- Public card trust reports document seasoned accounts. Do not use current limit distribution as starting limit distribution. Consumer market origination benchmarks from the existing funding-amount-benchmarks.md remain separate.

## Calibration design

1. Retain precise product/channel identifiers, sample window, score model/bureau, requested amount, income, monthly obligations, DTI definition, and relevant report characteristics. For business products retain business revenue, time in business, cash flow, guarantee and collateral scope. Do not use demographic/protected traits or proxies for protected traits as scoring inputs.
2. Separate prequalification, offer, final decision and disbursement. For approved-amount estimation, use initial limit or approved principal, not outstanding balance, spending power or requested amount. Model loan and card amount kinds separately.
3. For each product, use a dated independent holdout, sufficient sample size and measured empirical interval coverage. Track absolute amount error and calibration of approval probabilities separately. If only public marginal aggregates exist, present a reference/benchmark, not a probability or an interval with claimed coverage. Do not infer Prosper grade from mean scores.
4. Retain historical planning range independently of these public benchmarks; do not intersect unrelated populations' typical amounts and present the result as a predictive interval. Exact policy ceilings are conditional constraints, not statistical quantiles.
5. No actual application, adverse decision, personal data upload or underwriting-rule activation in this research PR.
