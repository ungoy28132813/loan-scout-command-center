-- Truist October 2026 application disclosures; existing Cash Rewards pricing untouched.
WITH products(name,slug,fee) AS (VALUES
 ('Truist Business Premium Credit Card','business-premium-rewards',299),
 ('Truist Business Travel Rewards Credit Card','business-travel-rewards',49)
), evidence AS (
 SELECT *, 'https://www.truist.com/small-business/credit-cards/'||slug||'/disclosures' AS url FROM products
)
INSERT INTO public.lender_products
(lender_id,name,product_type,official_url,amount_kind,pull_type,research_status,channel_scope,source_verified_on,published_apr_min,published_apr_max,apr_source_url,apr_as_of,product_note,application_checklist,application_guidance_source_url,application_guidance_verified_on,application_pull_risk)
SELECT l.id,e.name,'business_credit_card',e.url,'credit_limit','unknown','partially_verified',
'Business card application disclosure, October 2026; creditworthiness pricing and identity verification.',
DATE '2026-11-29',17.99,26.99,e.url,DATE '2026-10-01',
'Variable purchase APR based on creditworthiness and October 1, 2026 prime rate. First-year annual fee $0, then $'||e.fee||'; additional fee conditions may apply. No exact score, bureau or approval threshold disclosed.',
jsonb_build_array('Prepare each account opener’s legal name, address, date of birth and other identification information.','Be ready to provide an identity document if requested.','Confirm organization and representative credit-report authorization and actual inquiry type before applying.'),
e.url,DATE '2026-11-29','Credit reports may be obtained during application and account servicing; hard versus soft inquiry and bureau are not stated.'
FROM evidence e JOIN public.lenders l ON l.name='Truist'
ON CONFLICT(lender_id,name) DO NOTHING RETURNING name;
WITH evidence(product,slug,seed_key) AS (VALUES
 ('Truist Business Premium Credit Card','business-premium-rewards','truist-2026-premium-credit-verification'),
 ('Truist Business Travel Rewards Credit Card','business-travel-rewards','truist-2026-travel-credit-verification'),
 ('Truist Business Cash Rewards Credit Card','business-cash-rewards','truist-2026-cash-credit-verification')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,e.seed_key,
'Issuer may obtain reports and verify the credit standing of the organization and its representatives; identity information is collected and identification documents may be requested.',
'October 2026 product-specific application disclosure; application and subsequent servicing.',
false,'No exact minimum score, scoring model, bureau or hard/soft pull specified; no universal document list or automatic eligibility rule inferred.',
e.product||' Application Disclosure','https://www.truist.com/small-business/credit-cards/'||e.slug||'/disclosures',
'Credit Report; USA PATRIOT ACT; form 2610, Prime Rate as of October 1, 2026',DATE '2026-11-29','2026-10-01','primary_source_pending_owner'
FROM evidence e JOIN public.lenders l ON l.name='Truist' JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status;
