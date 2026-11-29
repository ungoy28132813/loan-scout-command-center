-- Dated evidence only. Never activate unreviewed rules.
-- Huntington November 2026 rendered disclosure; omit pricing because PDF text and rendered page differ.
INSERT INTO public.lender_products
(lender_id,name,product_type,official_url,amount_kind,pull_type,research_status,channel_scope,source_verified_on,product_note)
SELECT id,'Huntington Voice Business Credit Card','business_credit_card',
'https://www.huntington.com/-/media/pdf/VoiceBusinessCreditCardESS.pdf?la=en','credit_limit','unknown','partially_verified',
'Voice Business credit card; November 2026 terms and conditions, pages 1-2',DATE '2026-11-29',
'Business-use-only card. Authorized officer or owner applies; additional financial statements may be requested. Guarantors who agree to guarantee are jointly liable; universal guarantee requirement not established. Pricing omitted because rendered PDF and text extraction disagree.'
FROM public.lenders WHERE name='Huntington Bank'
ON CONFLICT(lender_id,name) DO NOTHING RETURNING name;

WITH evidence(lender,product,seed_key,criterion,scope,reason,title,url,locator,version_label) AS (VALUES
 ('Huntington Bank','Huntington Voice Business Credit Card','huntington-2026-voice-application',
  'Applicant must be at least 18; owner or authorized officer applies for the business. Financial statements may be requested. Consumer and business credit reports may be obtained.',
  'Voice Business Credit Card application and credit report authorization, November 2026 rendered disclosure.',
  'Age and officer authorization have no supported verified input; discretionary documentation and credit access do not establish a minimum score or pull type.',
  'Voice Business Credit Card Terms and Conditions','https://www.huntington.com/-/media/pdf/VoiceBusinessCreditCardESS.pdf?la=en','Rendered pages 1-2; form 09/26, information as of 11/2026','2026-11'),
 ('Huntington Bank','Huntington Voice Business Credit Card','huntington-2026-voice-guarantee',
  'When an applicant agrees to guarantee the account, that guarantor and the business are jointly and severally liable.',
  'Voice Business Credit Card application agreement; conditional guarantee liability.',
  'The source does not require every applicant to guarantee. Do not enforce a universal guarantee rule.',
  'Voice Business Credit Card Terms and Conditions','https://www.huntington.com/-/media/pdf/VoiceBusinessCreditCardESS.pdf?la=en','Rendered page 1; form 09/26','2026-09'),
 ('AmeriCU','AmeriCU Personal Unsecured Loan','americu-2026-personal-unsecured-pricing',
  'Unsecured personal loan rate and term depend on credit history and underwriting; marketed maximum up to $50,000 depends on score.',
  'Signature, Personal and Unsecured Loans pricing dated November 29, 2026.',
  'No exact score threshold, bureau or model disclosed. Starting APR is not a full range.',
  'AmeriCU Current Rates','https://www.americu.org/current-rates/','Signature, Personal and Unsecured Loans; November 29, 2026','2026-11-29'),
 ('AmeriCU','AmeriCU Personal Line of Credit','americu-2026-personal-line-pricing',
  'Marketed unsecured personal line up to $5,000; terms depend on credit history and credit approval.',
  'Personal Line of Credit rate disclosure dated November 29, 2026.',
  'No exact minimum score, model or bureau disclosed. Starting APR is not a full range.',
  'AmeriCU Current Rates','https://www.americu.org/current-rates/','Personal Line of Credit; November 29, 2026','2026-11-29'),
 ('Prosper','Prosper Personal Loan — Note Channel (individual borrower)','prosper-2026-note-existing-loan',
  'A second outstanding loan requires the first to be current, held at least six months, and combined outstanding principal within the published maximum, plus prior-borrower constraints.',
  'Note Channel, existing Prosper borrower with an outstanding loan; September 2, 2026 prospectus.',
  'Conditional on existing Prosper relationship and aggregate principal; not general minimum membership age.',
  'Prosper Funding LLC September 2026 prospectus','https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm','Borrowers; existing loan restrictions','2026-09-02'),
 ('Prosper','Prosper Personal Loan — Note Channel (individual borrower)','prosper-2026-note-prior-borrower',
  'Returning borrowers must have no prior Prosper loan charge-offs and no Prosper loan delinquency exceeding 15 days during the preceding 12 months.',
  'Note Channel prior Prosper borrowers only; September 2, 2026 prospectus.',
  'Lender-specific internal payment history; report-wide charge-offs and late counts cannot substitute.',
  'Prosper Funding LLC September 2026 prospectus','https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm','Borrowers; prior-borrower restrictions','2026-09-02')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,e.title,e.url,e.locator,DATE '2026-11-29',e.version_label,'primary_source_pending_owner'
FROM evidence e JOIN public.lenders l ON l.name=e.lender JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status;
