# Enforced lender coverage: 70% milestone
Baseline: 8 of 24 catalog lenders, 28 active rules across 12 products. At least 17 of 24 lenders (70.83%) must have an active, exact, source-backed rule to reach 70%. Nine additional distinct lenders are required. More rules at an already-covered lender do not advance this metric.

## First Citizens candidate (not active)
- Product: First Citizens SBA Express Loans, e88ff23b-ab75-4130-ad9c-36a87b327f42.
- Exact primary authority: 2026 annual edition of 13 CFR 120.110(a), https://www.govinfo.gov/content/pkg/CFR-2026-title13-vol1/xhtml/CFR-2026-title13-vol1-part120-subpartA-subjectgroup-id663.html, locator §120.110(a). Annual edition as of January 1, 2026; not a claim that the provision first took effect on that date.
- Program corroboration: SBA 7(a) eligibility, https://legacy.sba.gov/funding-programs/loans/7a-loans, last updated March 26, 2026, "Am I eligible?".
- Lender-specific connection: First Citizens, October 26, 2026, https://www.firstcitizens.com/small-business/insights/finance/sba-express-loans-for-growing-businesses, "What is an SBA Express loan?" identifies SBA Express as a 7(a) program and "Requirements and eligibility" identifies for-profit operation. Do not turn the typical one-year operating-history guidance into an enforced minimum.
- Scope: only the actual borrowing business for this specific SBA Express request. For-profit subsidiaries of nonprofit parents are eligible under §120.110(a); evaluate the borrower, not parent ownership. Verified yes/no evidence, not inferred from a name, an individual's identity, or a general credit report.
- Candidate key sba_express_for_profit, input sba_for_profit_e88ff23bab754130ad9c36a87b327f42, threshold 1, text_threshold sba_13cfr120110a_2026_01, mode any, verified facts required, null bureau/model/window. Proposed source-check date 2026-12-01, 180-day review window; effective date not asserted.
- Program eligibility is distinct from proprietary credit underwriting. No approval, approved amount, pricing, or general SBA eligibility inferred.
- Engine and questionnaire support only. Before staging, managed schema reconciliation, precise allowlist and scope constraints, isolated SQL regression, current source recheck, and owner review are required. No live database changes or activation in this PR.

## Nine distinct lender targets
These are discovery priorities, not approved rules or predictions of activation:
| Lender | Product / evidence target | Unresolved activation condition |
|---|---|---|
| First Citizens | SBA Express for-profit borrowing entity | Engine candidate; managed migration and source review |
| Navy Federal | GO REWARDS repeat-card timing and open card count, https://www.navyfederal.org/loans-cards/credit-cards/faqs.html | Obtain a dated policy, exact 90-day counting convention, exclusions and complete issuer history; do not transfer to GO BIZ |
| Chase | Business Line of Credit, https://www.chase.com/business/support/banking/bloc-faqs | Exact dated revenue, ownership and operating-history conditions; score model/bureau unresolved |
| Happy Money | The Payoff Loan, https://happymoney.com/getting-approved | Exact dated lender/channel policy for verifiable income or credit condition; do not infer score model or use a shared dated pricing footer to date a policy |
| Truist | Simple Business Loan, https://www.truist.com/small-business/loans/simple-business-loan | Dated policy for revenue-based request cap and startup/nonprofit scope, distinct from approval amount |
| KeyBank | Preferred Credit Line, https://www.key.com/personal/loans-lines/personal-line-of-credit.html | Date and scope of online relationship requirement; pricing cutoff is not approval |
| DCU | Signature Personal Loan, https://www.dcu.org/borrow/personal-loans/signature-personal-loans.html | Exact dated eligibility condition; direct deposit discount and another product's Quick Loan membership duration are not transferable |
| NIH FCU | Personal Loan, https://www.nihfcu.org/apply-for-loan/ | Dated product-specific application eligibility, distinct from disbursement membership prerequisite |
| M&T | Business Access Line, https://www.mtb.com/business/business-financing/small-business-lines-of-credit | Exact dated objective condition; discretionary group exposure review is not an automatic cap |

These targets are an initial work queue, not an exhaustive commitment to these specific lenders. Replace a target if better primary evidence becomes available. A lender counts only once the exact active rule is verified in production. Do not count preparation guidance, pending candidates, code support, or funding-stage checks as newly activated underwriting rules.
