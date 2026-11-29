-- November 2026 Citizens issuer disclosure, pages 1-4. No approval thresholds inferred.
WITH evidence(name,apr_min,apr_max,intro_cycles) AS (VALUES
 ('Citizens Business Platinum Mastercard',11.99,22.99,12),
 ('Citizens Everyday Points Business Mastercard',14.99,24.99,6)
)
INSERT INTO public.lender_products
(lender_id,name,product_type,official_url,amount_kind,pull_type,research_status,channel_scope,source_verified_on,published_apr_min,published_apr_max,apr_source_url,apr_as_of,product_note)
SELECT l.id,e.name,'business_credit_card','https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf','credit_limit','unknown','partially_verified',
'Business Mastercard disclosure covering credit limits up to $50,000; personal guarantee required; actual limit and new application eligibility unknown',
DATE '2026-11-29',e.apr_min,e.apr_max,'https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf',DATE '2026-11-02',
'November 2026 disclosure: introductory purchase APR 0% for first ' || e.intro_cycles || ' billing cycles, then variable tiered pricing; no annual fee. Disclosure scope is not a guaranteed or universal maximum limit. Personal guarantee required. Offer applies to new accounts without an existing Citizens Business Mastercard. No minimum score, bureau or scoring model stated.'
FROM evidence e JOIN public.lenders l ON l.name='Citizens'
ON CONFLICT (lender_id,name) DO NOTHING
RETURNING name;

WITH evidence(seed_key,product_name,criterion,scope,reason,locator) AS (VALUES
('citizens-2026-platinum-guarantee','Citizens Business Platinum Mastercard','Personal guarantee and joint liability for business card obligations required.','Business Platinum Mastercard, disclosure scope up to $50,000','No verified guarantee-consent input or supported guarantee rule; review with applicant.','November 2026 disclosure, page 1'),
('citizens-2026-everyday-guarantee','Citizens Everyday Points Business Mastercard','Personal guarantee and joint liability for business card obligations required.','Everyday Points Business Mastercard, disclosure scope up to $50,000','No verified guarantee-consent input or supported guarantee rule; review with applicant.','November 2026 disclosure, page 1'),
('citizens-2026-platinum-offer','Citizens Business Platinum Mastercard','Advertised offer restricted to new accounts where business has no existing Citizens Business Mastercard.','Advertised offer only; not general card approval eligibility','Offer restriction cannot be applied as universal underwriting denial.','November 2026 disclosure, page 4'),
('citizens-2026-everyday-offer','Citizens Everyday Points Business Mastercard','Advertised offer restricted to new accounts where business has no existing Citizens Business Mastercard.','Advertised offer only; not general card approval eligibility','Offer restriction cannot be applied as universal underwriting denial.','November 2026 disclosure, page 4')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,'Citizens Business Credit Card Disclosure','https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf',e.locator,DATE '2026-11-29','November 2026; rates as of November 2'
FROM evidence e JOIN public.lenders l ON l.name='Citizens' JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product_name
ON CONFLICT (seed_key) DO NOTHING
RETURNING seed_key,review_status;

-- SoFi company filing, signed November 5, 2026; qualitative underwriting only.
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label)
SELECT p.id,'sofi-2026-q3-underwriting','SoFi personal loan underwriting considers credit report attributes, industry scores, proprietary assessments and repayment capacity from free cash flow.',
'Personal lending; Q3 2026 company disclosure, not a channel-specific eligibility matrix',false,
'No exact model, bureau, numeric cutoff or cash-flow formula disclosed; cannot enforce.',
'SoFi Technologies Q3 2026 Form 10-Q','https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm',
'Management discussion, underwriting process; signed November 5, 2026',DATE '2026-11-29','2026-11-05'
FROM public.lenders l JOIN public.lender_products p ON p.lender_id=l.id
WHERE l.name='SoFi' AND p.name='SoFi Personal Loan'
ON CONFLICT (seed_key) DO NOTHING
RETURNING seed_key,review_status;
