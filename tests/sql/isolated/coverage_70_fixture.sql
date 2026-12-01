-- Synthetic retained sources only. Never run against production.
ALTER TABLE public.source_review_candidates ADD UNIQUE(seed_key);
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,source_title,source_url,version_label,verified_on,review_status)
VALUES
('e88ff23b-ab75-4130-ad9c-36a87b327f42','firstcitizens-2026-10-sba-program-eligibility','Synthetic retained note','Synthetic scope','Synthetic retained source','https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs','2026-10-01',DATE '2026-11-30','pending'),
('29086b08-f3dc-48b9-ba73-d2cf28a8dc9b','amex_personal_20261023_min_request','Synthetic retained note','Synthetic scope','Synthetic retained source','https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','Last modified 2026-10-23; effective date not stated',DATE '2026-11-30','kept_as_note');
