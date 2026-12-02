# Three-factor credit report screening
User scope change: credit score, collections, and charge-offs only. Other active requirements remain available in full underwriting and the optional full report-screening view. The focused ranking excludes them, without asserting the lender waives them.

Live database baseline (December 1, 2026): one active rule in the three selected categories, Prosper Note Channel individual borrower, TransUnion FICO 8 >=600. No active max_collections or max_chargeoffs rules. The 28 all-category active rules and eight covered lenders remain unchanged.

Retained official score references, separately labeled and compared numerically against each verified compatible FICO reading:
- Amex Business Line of Credit: 660 minimum; higher minimums can apply. https://www.americanexpress.com/en-us/business/business-line-of-credit/
- Chase Business Line of Credit: 660. https://www.chase.com/business/support/banking/bloc-faqs
- Chase Term Loan: 660 standard published business-financing reference; exceptions and exact term-loan applicability remain unresolved. https://www.chase.com/business/banking/loans
- Happy Money Payoff Loan: 620; issuer language describes a broader credit picture, not a guarantee. https://happymoney.com/getting-approved

The four retained structured records have unknown exact scoring model/bureau or policy dates. The UI displays their existing verified-source review window and limitations and compares the numeric threshold separately to actual modeled FICO readings. This is not a new owner-approved rule, approval status, or substitute for the lender's actual score. No VantageScore conversion. The focused view keeps missing collections and charge-off thresholds unknown; never assume zero is required. A Prosper-specific repeat-loan charge-off policy is not a report-wide charge-off maximum.

Other findings: Best Egg's current calculator page says there is no single minimum credit score (https://www.bestegg.com/personal-loan-calculator/); KeyBank's FICO 780 is a lowest-rate condition, not general eligibility; AmeriCU Quick Cash advertises no credit check (https://www.americu.org/personal-loans/), not a zero-score cutoff. These are not counted as enforced three-factor rules. No new source qualifies for hard activation in this change.

No schema migration, database writes, or deletion of existing underwriting rules. No new private applicant data. Synthetic tests exercise focused compatibility and retained threshold comparisons. Preserve original funding-estimate evidence and full-mode behavior.
