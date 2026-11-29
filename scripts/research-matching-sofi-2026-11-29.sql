-- Public source evidence only; no activation or existing-record modifications.
-- SoFi Personal Loan Eligibility, current as of December 2025, re-opened 2026-11-29.
-- Owner-expanded archive window begins July 2025; no fabricated exact publication day.
WITH evidence(seed_key,criterion,scope,reason,locator) AS (VALUES
 ('sofi-2025-personal-employment-alternatives',
  'Personal loan eligibility considers employment, sufficient alternative income, or an employment offer starting within 90 days.',
  'SoFi Personal Loan Eligibility; criteria current as of December 2025, corroborated by 2026 Help Center.',
  'Alternative qualification paths are not equivalent to a single minimum income or employment-duration threshold.',
  'Personal Loan Eligibility, employment condition'),
 ('sofi-2025-personal-repeat-payment-history',
  'For an additional personal loan, each existing SoFi personal loan must have at least three payments made and its three latest payments must have been timely.',
  'SoFi Personal Loan Eligibility; existing SoFi personal loan borrowers only; criteria current as of December 2025.',
  'Requires lender-specific, per-loan verified payment history; generic bureau late-payment counts cannot establish this.',
  'Personal Loan Eligibility, existing personal loan condition')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,'SoFi Eligibility Criteria',
'https://www.sofi.com/eligibility-criteria/',e.locator,DATE '2026-11-29','2025-12 (month precision)','primary_source_pending_owner'
FROM evidence e JOIN public.lenders l ON l.name='SoFi'
JOIN public.lender_products p ON p.lender_id=l.id AND p.name='SoFi Personal Loan'
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status;
