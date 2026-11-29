# Master audit checkpoint - 2026-11-29

Scope: SmartCredit PDFs only; public lender evidence explicitly dated January 1 through November 29, 2026. No client names, reports, report values, or identifiable golden fixtures may be committed. Earlier audits remain the baseline; this checkpoint records new work, not a repeat audit.

## Code and testing
- PR #11, merge e95d5de4b57f097c66bf9304533a127278319db5, CI run 46251603627: 280 tests passed across 30 files. TypeScript, lint (0 errors, 11 existing warnings), production build and credential history scan passed. First run failed TypeScript/formatting; corrected before merge.
- Two private PDFs were checked locally: 33 pages, 101 bureau account appearances, 90/90 selected independent printed-summary and reconciliation checks. This was not an execution of the application parser against complete manually labeled golden data. Do not claim 99.9% accuracy. Neither text layer states an explicit score model; retain unknown unless verified.
- New local credit profile preview separates open individual/joint revolving lines from authorized-user/terminated accounts. Missing limits, incomplete reconciliation and unknown ownership prevent unsupported utilization conclusions. Preview is not an approved fact or persisted database profile.
- Matching engine guards against conflicting scores, invalid thresholds, stale/future/invalid evidence, negative debt, secondary-only evidence and critical warnings. Exact bureau/model required; no FICO conversion.
- Planner keeps unselected relevant accounts in the denominator and blocks incomplete/reversed APR ranges, fractional terms, unsupported amount kinds and requests outside a documented amount range. Existing stored account scope/ownership is incomplete; projected utilization is not a lender decision.
- No Lovable AI build requested. Lovable source synchronization confirmed for PR #11; production deployment not independently verified.

## 24-lender screening ledger
All catalog lenders were screened for additional dated evidence. A pricing disclosure, product existence, general education or securitization criterion is not an applicant approval rule. Undated pages and material outside the date window are not new verified rules.

| Lender | Disposition |
|---|---|
| American Express | New Graphite business card; 2026-03-25 agreement, variable Pay Over Time margin only. |
| AmeriCU | 2026-11-29 rates: unsecured loan advertised up to $50,000, term up to 60 months; personal LOC up to $5,000. Quick Cash eligibility section lacks its own qualifying date; no new approval rule. |
| Bank of America | 2026 educational material is not a product threshold; existing entries retained. |
| Best Egg | No new dated primary approval rule verified. |
| Chase | No new dated primary approval rule verified. |
| Citizens | Product pages not sufficiently dated; older agreements excluded. |
| Digital Federal Credit Union (DCU) | No new dated primary approval rule verified. |
| Dollar Bank | No new dated primary approval rule verified. |
| Elan Financial Services | 2026-10-05 issuer launch identifies Unlimited Cash Card; partner-specific access unverified. |
| Fifth Third Bank | 2026-09-01 Truly Simple launch; standard APR dated 2026-08-25. |
| First Citizens Bank | No new dated primary approval rule verified. |
| FNBO (First National Bank of Omaha) | No new dated primary approval rule verified. |
| Happy Money | Do not turn an unspecified FICO version into an exact model rule; no new dated approval rule verified. |
| Huntington Bank | No new dated primary approval rule verified. |
| KeyBank | 2026-11-27 pricing footnote: 780 FICO applies to lowest advertised rate, not approval. Pending note only. |
| M&T Bank | Dated card disclosure is pricing evidence, not an applicant cutoff. |
| My Apex Card | Issuer/product identity unresolved; no catalog entry invented. |
| Navy Federal Credit Union | GO REWARDS disclosure dated 2026-11-02. |
| NIH Federal Credit Union | 2026-11-26 rate table has discrete 36/48/60-month loan terms; as-low-as rates are not a full range. |
| Prosper | September 2026 SEC prospectus reconfirms existing individual Note Channel rules; separate joint and deduplicated inquiry criteria not activated. |
| SoFi | 2026 general/historical pricing material is not new product-specific approval evidence. |
| Truist | Dated rate/prime information does not establish applicant cutoff. |
| Wells Fargo | 2026 educational material is not an exact numeric approval rule. |
| Zions Bank | 2026-05-01 business-card agreement identifies AmaZing Rate, Rewards, Cash. New application availability unknown. |

## Primary source register
- American Express, March 25 agreement: https://www.americanexpress.com/content/dam/amex/en-us/company/legal/cardmember-agreements/public-site-adhoc-2026-03-25-graphite/graphite-business-cash-unlimited-03-25-2026.pdf
- Elan, October 5 launch: https://www.elanfinancialservices.com/credit-card/news-and-community/unlimited-cash-card.html
- Fifth Third, September 1 release, rates as of August 25: https://www.53.com/content/fifth-third/en/media-center/press-releases/2026/press-release-2026-09-01.html
- Navy Federal, November 2 disclosure: https://aec-content.navyfederal.org/content/dam/nfculibs/pdfs/credit-debit-cards/nfcu_573go.pdf
- Zions, effective May 1, Addendum 2: https://www.zionsbank.com/content/dam/zbna/disclosures/localized/zfnb/business/business-credit/business-credit-card-agreementut.pdf
- KeyBank, rates as of November 27: https://www.key.com/personal/loans-lines/personal-line-of-credit.html
- Prosper, September 2 SEC prospectus: https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm
- AmeriCU, November 29 dated rate table only: https://www.americu.org/current-rates/
- NIH FCU, November 26 dated rate table: https://www.nihfcu.org/personal/loans-credit-cards/consumer-loans/loans-lines/

## Catalog changes
The companion SQL script records seven new partially verified product identities and two pending, non-enforceable review notes. No active underwriting rule is inserted or changed. Variable margins are recorded in notes, not APR range fields. Dated existing-account disclosures alone do not establish new application availability. No product is treated as guaranteed funding. Existing owner-edited records are preserved.

## Open items
- Run the actual application parser on private, independently labeled PDF golden corpus; verify every field and evidence span, including color-coded payment grids. Real-report full-field accuracy remains unknown.
- Persist separately verified account dates, ownership, and scope; implement and validate lender-specific deduplication and joint-borrower logic before enforcing those rules.
- Obtain additional dated issuer underwriting disclosures, exact bureau/model and channel-specific rules. Do not invent unpublished limits. Two new review notes require owner review.
- Verify actual production deployment and end-to-end user workflow.
