-- Zions existing card identities and pricing are already recorded. Only new evidence here.
-- Issuer agreement effective May 1, 2026, revised February 17, 2026.
WITH evidence(product_name,slug) AS (VALUES
 ('Zions AmaZing Cash Business Card','cash'),
 ('Zions AmaZing Rate Business Card','rate'),
 ('Zions AmaZing Rewards Business Card','rewards')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,effective_date,version_label)
SELECT p.id,'zions-2026-' || e.slug || '-credit-investigation',
'The card agreement permits credit investigations and requests for updated financial statements or a refreshed application. Named guarantors are included in the account-holder definition.',
'Existing card agreement and Addendum 2; ongoing account obligations, not an application cutoff.',
false,'No exact bureau, score model, pull type, income minimum or universal guarantee requirement is published. Do not enforce as an approval condition.',
'Zions Business Credit Card Agreement and Disclosure',
'https://www.zionsbank.com/content/dam/zbna/disclosures/localized/zfnb/business/business-credit/business-credit-card-agreementut.pdf',
'Sections 2.0 and 20.0, Addendum 2; effective May 1, 2026',DATE '2026-11-29',DATE '2026-05-01','2026-05-01'
FROM evidence e JOIN public.lenders l ON l.name='Zions Bank'
JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product_name
ON CONFLICT (seed_key) DO NOTHING
RETURNING seed_key,review_status;

-- Keep Citizens guarantee evidence pending. Product-specific willingness can now be represented.
-- This disclosure applies to credit limits up to $50,000 only; owner must confirm applicability before activation.
UPDATE public.source_review_candidates c
SET rule_key='requires_personal_guarantee', threshold=1,
    input_key='guarantee_' || replace(c.product_id::text,'-',''),
    requires_verified_facts=true, representable=true,
    not_enforced_reason='Owner review required. A verified yes is willingness only; actual legal guarantee remains unknown. Restrict to the documented disclosure scope up to $50,000.'
FROM public.lender_products p JOIN public.lenders l ON l.id=p.lender_id
WHERE c.product_id=p.id AND l.name='Citizens' AND c.review_status='pending'
AND c.evidence_status='primary_source_pending_owner'
AND c.seed_key IN ('citizens-2026-platinum-guarantee','citizens-2026-everyday-guarantee')
AND c.source_url='https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf'
AND p.channel_scope ILIKE '%up to $50,000%'
RETURNING c.seed_key,c.review_status,c.representable;
