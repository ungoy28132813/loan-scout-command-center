# Repository research reconciliation — 2026-11-30

Scope: indexed repository search for underwriting, eligibility, research, source-review candidates, 2025, and bureau pulls; actual source file reads and live database seed-key comparisons. This is not a certification that every Git object, historical branch or external research report was examined.

## Reconciled evidence

- November 16 original seed: all 13 static candidate keys present.
- November 29 research SQL: checked the literal evidence keys across ten research and Amex seed files; no missing literal candidate key found. The generated three Zions credit-investigation keys are present. The two audit keys in research-catalog are present.
- Reference README, supplemental research, implementation handoff, family matrix, and technology roster were consulted. Family coverage is 96 lender/family rows with unknown fields; not 96 named products or usable policies. The technology roster is an institutional/vendor reference, not a product approval matrix.
- Original archive is reference-only; do not blindly replay historical SQL or duplicate reviewed rows.

## Recovered leads and live notes

Four new non-enforced notes inserted idempotently:
- bofa-unsecured-line-official-current-ownership: minimum two years under existing ownership, exact unsecured line; https://business.bankofamerica.com/en/business-loans/unsecured-line-of-credit
- keybank-preferred-line-official-residency: AK, CO, CT, ID, IN, MA, ME, MI, NY, OH, OR, PA, UT, VT, WA; https://www.key.com/personal/loans-lines/personal-line-of-credit.html
- keybank-preferred-line-online-relationship: existing client required for online applications, not necessarily branch applications; same source.
- keybank-unsecured-loan-lowest-rate-780: lowest-rate FICO criterion, not approval minimum; https://www.key.com/personal/loans-lines/unsecured-personal-loan.html

Official sources reopened November 30; publication/effective dates not established. Retain as notes under the current August 2025–November 2026 research-date window. KeyBank Personal Loan state requirement independently reconfirmed; existing note preserved. NIH FCU and DCU product pages reopened but do not establish precise membership-at-funding policy date; no new cutoff inferred.

## Catalog gaps in the archive

The supplemental archive explicitly lists Bank of America Business Advantage Credit Line Cash Secured, which is absent from the 63-product live catalog. Official product page https://business.bankofamerica.com/en/business-loans/cash-secured-line-of-credit confirms six months under current ownership, $50,000 annualized revenue, bank account and security deposit requirements, $1,000–$50,000 advertised line. Current page undated; exact product scope must remain separate from unsecured credit line. Not added to catalog during this reconciliation.

Other previously named research leads not in the live catalog include DCU Quick Loan, Prosper Credit Card, American Express Business Loans, Navy Federal Personal Loan, Chase Sapphire products, Citizens Business LOC and First Citizens equipment financing. These remain product-identity and current-availability leads, not established active policies. My Apex Card remains an unresolved product identity.

## Live result

24 lenders, 63 catalog products; 23 active rules across 11 products. Four new notes are not activations. No application code, permissions, client records, or migration schema changed. Preserve existing review and authorization controls. Next: exact dated product source recovery and engine support for remaining criteria, not generic family-level threshold import.
