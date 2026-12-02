-- Reference notes only. Dry-run by default; never activates a lender rule.
BEGIN;
WITH evidence(product_id,product_name,seed_key,url) AS (VALUES
 ('d977add7-50f8-4e22-9fea-7f3045f3a867'::uuid,'Bank of America Business Advantage Credit Line','bofa-unsecured-line-typical-fico','https://business.bankofamerica.com/en/business-loans/unsecured-line-of-credit'),
 ('9f1a6690-4a9c-419f-8cc6-24765690f6d0'::uuid,'Bank of America Business Advantage Term Loan','bofa-term-typical-fico','https://business.bankofamerica.com/en/business-loans/unsecured-loan')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status,stale_after_days)
SELECT p.id,e.seed_key,'Personal FICO above 700 is typically required.',
 e.product_name || '; unsecured product only; personal score guidance.',false,
 'Typical profile, not an absolute cutoff. Policy date, bureau and model version not established.',
 e.product_name,e.url,'Qualifications',DATE '2026-12-01','Official page checked 2026-12-01; policy date unknown','primary_source_pending_owner',90
FROM evidence e
JOIN public.lender_products p ON p.id=e.product_id AND p.name=e.product_name
JOIN public.lenders l ON l.id=p.lender_id AND l.name='Bank of America'
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status,representable;
ROLLBACK;
