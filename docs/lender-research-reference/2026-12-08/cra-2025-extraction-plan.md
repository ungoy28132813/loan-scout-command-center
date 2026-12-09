# CRA 2025 institution origination extraction plan

FFIEC released the 2025 data on 2026-11-05. Both ZIP downloads failed in this session; no lender totals were computed. Use the official links in cra2025Release.

- Join transmittal and disclosure by respondent ID and agency, not institution-name substring; confirm ID_RSSD and legal entity against the catalog. Preserve mergers, affiliate attribution and reporting-year identity.
- TS.DAT fixed-width: respondent ID characters 1–10, agency 11, year 12–15, respondent name 16–45, ID_RSSD 133–142. Confirm actual length and exact identifiers.
- Disclosure record length 145. Filter D1-1, year 2025, loan type 4, action 1; report level 004 (national total inside and outside assessment areas), blank geography and income-group totals. Require exactly one national total for each respondent/agency; do not add other summary levels. Review source records if ambiguous.
- Fields 16–21 at chars 46–105, six ten-character numeric fields: counts and dollars in thousands for <=100k, >100k to <=250k, >250k to <=1m. Fields 22–23 at 106–125 count and amount for business revenues <=1m; 24–25 at 126–145 affiliate count/amount. Compute each bucket average only if count positive, multiply dollars by 1000, and report counts/denominators and affiliate scope. No product split, no applicant scores, no denials.
- Store only institution aggregates, definitions, exact source hashes and reconciliation diagnostics. Do not map CRA buckets to a specific card or term loan, use geographic income group as applicant income, or infer calibration from coarse counts.

Official specifications: https://www.ffiec.gov/sites/default/files/data/cra/flat-files/25FlatDiscSpecs.pdf (pages 2–4) and https://www.ffiec.gov/sites/default/files/data/cra/flat-files/25FlatTransSpecs.pdf (page 1).
