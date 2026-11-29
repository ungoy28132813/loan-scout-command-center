-- Dated primary evidence: September 2, 2026 Prosper prospectus, Borrowers section.
-- Positive income is a separate strictly greater-than condition, not an inclusive $0 minimum.
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,rule_key,threshold,text_threshold,application_mode,requires_verified_facts,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,'prosper-2026-note-positive-income',
'Annual income must be strictly greater than zero.',
'Individual Note Channel only; not other lending channels or joint applicants.',
true,'min_annual_income',0,'exclusive_minimum','individual',true,
'Prosper Funding LLC September 2026 prospectus',
'https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm',
'Borrowers; prospectus dated September 2, 2026',DATE '2026-11-29','2026-09-02','primary_source_pending_owner'
FROM public.lender_products p JOIN public.lenders l ON l.id=p.lender_id
WHERE l.name='Prosper' AND p.name='Prosper Personal Loan — Note Channel (individual borrower)'
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status;

WITH evidence(lender,product,seed_key,criterion,scope,reason,title,url,locator,version_label,evidence_status) AS (VALUES
 ('FNBO (First National Bank of Omaha)','FNBO Personal Line of Credit','fnbo-2026-personal-line-offer-region',
  'The advertised consumer unsecured line offer applies to residents of CO, IA, IL, KS, MO, NE, SD, TX and WY within the lending area; terms depend on relationship and credit qualifications.',
  'Dated November 2, 2026 standard variable pricing disclosure and specific introductory offer.',
  'Offer region includes a narrower lending-area qualifier; not evidence of universal product eligibility or a minimum score.',
  'FNBO Personal Loans and Lines of Credit',
  'https://www.fnbo.com/personal-banking/personal-loans','Important Information, variable rates as of November 2, 2026','2026-11-02','primary_source_pending_owner'),
 ('NIH Federal Credit Union','NIH FCU Personal Loan','nihfcu-2026-personal-loan-qualifications',
  'Lowest advertised rates depend on credit qualifications; approved pricing also depends on credit and payment history and payment method. Automatic-debit discount is 0.25 percentage points.',
  'Personal loan pricing as of October 30, 2026; not a credit score or approval threshold.',
  'No exact score model, minimum score or bureau; lowest advertised rates are not a full APR range.',
  'NIHFCU Personal Loans & Lines','https://www.nihfcu.org/personal/loans-credit-cards/consumer-loans/loans-lines/',
  'Personal Loan Rates; all information as of October 30, 2026','2026-10-30','primary_source_pending_owner'),
 ('NIH Federal Credit Union','NIH FCU Personal Line of Credit','nihfcu-2026-personal-line-qualifications',
  'Approved pricing depends on credit and payment history and payment method. Advertised starting APR 10.74% includes an automatic-debit discount.',
  'Personal line pricing as of October 30, 2026.',
  'Starting APR is not a full pricing range or published approval threshold.',
  'NIHFCU Personal Loans & Lines','https://www.nihfcu.org/personal/loans-credit-cards/consumer-loans/loans-lines/',
  'Personal Line of Credit Rates; all information as of October 30, 2026','2026-10-30','primary_source_pending_owner'),
 ('Bank of America','Bank of America Business Advantage Credit Line','bofa-2026-secondary-business-line-criteria',
  'Dated third-party review reports 700 personal credit score, $100,000 annual revenue and two years in business for its comparison of unsecured lines.',
  'Bankrate review, October 22, 2026; general unsecured line comparison, not confirmed exact underwriting for every channel.',
  'Secondary report, score model and channel scope not established; primary qualification page has no verified policy date.',
  'Bankrate business lines of credit comparison','https://www.bankrate.com/loans/small-business/business-line-of-credit/',
  'Bank of America How to qualify; updated October 22, 2026','2026-10-22','secondary_source_pending_owner')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,e.title,e.url,e.locator,DATE '2026-11-29',e.version_label,e.evidence_status
FROM evidence e JOIN public.lenders l ON l.name=e.lender JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status;
