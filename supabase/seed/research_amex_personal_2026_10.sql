-- Owner-review candidate seed. No lender_rules are created or activated.
-- Source last modified 2026-10-23; this is not represented as an effective date.
-- Execute only through the authorized project administration workflow.
INSERT INTO public.source_review_candidates
  (seed_key, product_id, criterion, scope, representable, not_enforced_reason,
   source_title, source_url, source_locator, verified_on, effective_date, version_label,
   evidence_status, review_status)
SELECT v.seed_key, p.id, v.criterion, 'American Express Personal Loans; offer-specific application',
  false, v.reason, 'American Express Personal Loans Terms and Conditions',
  'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/',
  v.locator, DATE '2026-11-29', NULL, 'Last modified 2026-10-23; effective date not stated',
  'primary_source_pending_owner', 'pending'
FROM (VALUES
  ('amex_personal_20261023_offer', 'An offer to apply and continuing eligibility are required.', 'An offer cannot be established from a credit report and no exact matching rule represents it.', 'Eligibility, Use and Verification'),
  ('amex_personal_20261023_card', 'An active American Express Card is required.', 'The active-card relationship cannot be inferred reliably from the report alone.', 'Eligibility, Use and Verification'),
  ('amex_personal_20261023_repeat', 'After accepting a prior American Express Personal Loan, wait at least 60 days after signing the most recent loan agreement and receive a new pre-approved offer before applying again.', 'Agreement timing and the new offer are not established by report-only evidence.', 'Eligibility, Use and Verification'),
  ('amex_personal_20261023_exposure', 'No more than two American Express Personal Loans and/or American Express Business Loans may be active at the same time.', 'The combined active-loan condition cannot be safely inferred or mapped from a report alone.', 'Eligibility, Use and Verification'),
  ('amex_personal_20261023_purpose', 'Loan proceeds may not be used for business, real estate, securities, post-secondary education or vehicle purchases other than a vehicle down payment; other legal or agreement restrictions also apply.', 'Intended use is not established by report-only evidence and the restriction is not a credit compatibility rule.', 'Eligibility, Use and Verification'),
  ('amex_personal_20261023_min_request', 'The requested loan amount must be at least $3,500.', 'This is a request-amount condition, not an applicant-specific funding estimate or a credit-report criterion.', 'Fund Disbursement')
) AS v(seed_key, criterion, reason, locator)
JOIN public.lender_products p ON p.id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid
JOIN public.lenders l ON l.id = p.lender_id
WHERE l.name = 'American Express' AND p.name = 'American Express® Personal Loans'
  AND p.product_type = 'personal_loan'
ON CONFLICT (seed_key) DO NOTHING;
