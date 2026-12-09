# Borrower-profile calibration research — 2026-12-08

## Coverage and boundaries

See borrower-profile-calibration-ledger.json for the exact 63 catalog product IDs and retained public evidence. There are 24 lender identities, including My Apex Card without a product. Batch 134: 54 of 63 product rows have some borrower-profile or contextual evidence; 9 remain not established. Five scope-limited profile/program references are unchanged; one related channel aggregate, one matched-card reference, one anecdote plus category reference, 17 portfolio-context and 29 institution-category references make up the other 49 rows. Do not treat these classes as equivalent. No calibrated prediction is authorized by this research alone.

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

## Batch 134 evidence boundary and remaining gaps

- SoFi small business Q3 2026 origination volume is $27.051m; $14.7m is on behalf of third parties. Reported $37,702 is average loan balance, not mean original principal or a proposed individual amount. KeyBank commercial cards, M&T commercial revolving credit, Truist mixed consumer lending, and Huntington mixed small business lending are aggregate contexts only.
- FNBO and Dollar Bank RC-C fields RCONB539 and RCONK207 are outstanding category balances from secondary transcriptions, not product originations. Preserve reporting period; obtain original FFIEC rows before using as validated statistics.
- Huntington report footnote explicitly includes small business cards in mixed loan counts/balances, but the PDF screenshot request failed; text only was inspected. No Voice-specific statistic.
- July 27 Chase SF-3/A verifies offer mechanics for My Chase Loan, not a borrower distribution. Do not count this as new credit capacity or an origination profile.
- AmeriCU Quick Cash: NCUA June 2026 secondary transcription shows zero reported PAL I/II loans; this does not establish Quick Cash activity because PAL reporting applies to federal credit unions under specific program rules. Do not interpret zero as no Quick Cash funding. https://ncuso.org/credit-union/68433/financials/
- Remaining gaps: AmeriCU Quick Cash, Chase My Chase Loan, Citizens Business Platinum and Everyday Points, Elan Unlimited Cash, FNBO Evergreen Business Edition, and Zions AmaZing Cash, Rate and Rewards Business Cards. Out-of-window anecdotes, different card products, undated offer ranges and consumer-only portfolio data do not close these gaps.
- Research-only branch; no production rules, approval probabilities, funding estimates or personal data changed.
