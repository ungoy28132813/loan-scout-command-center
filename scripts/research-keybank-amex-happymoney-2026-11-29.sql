-- Only new dated research; preserve existing pricing and owner review decisions.
WITH evidence(lender,product,seed_key,criterion,scope,reason,title,url,locator,version_label,evidence_status) AS (VALUES
 ('KeyBank','KeyBank Business Rewards Card','keybank-2026-rewards-financial-review',
  'Issuer may request annual financial statements and guarantor financial statements within 30 calendar days, and quarterly statements on request. Standard APR pricing varies with creditworthiness.',
  'Business Rewards Mastercard agreement, ongoing account obligations and dated pricing, not initial credit eligibility.',
  'No numeric score, financial threshold, exact bureau or universal guarantee requirement disclosed.',
  'KeyBank Business Rewards Mastercard Cardmember Agreement',
  'https://online1.keybank.com/dcm/GetEdasDisclosure?action=special&bn=101&name=KeyBank+Business+Rewards+MasterCard+CardMember+Agreement&output=html_complete&pa=INST&pd=1601&pg=CCA&sp=SBRR',
  'Financial/Management Information; Rates and Fees Table, as of November 25, 2026','2026-11-25','primary_source_pending_owner'),
 ('KeyBank','KeyBank Business Cash Rewards Card','keybank-2026-cash-financial-review',
  'Issuer can request annual and guarantor financial statements within 30 calendar days and quarterly statements when requested. The variable standard purchase APR depends on creditworthiness.',
  'Business Cash Rewards Mastercard agreement, ongoing account obligations and dated pricing, not initial credit eligibility.',
  'No exact bureau, score model, score cutoff or quantified business financial eligibility disclosed.',
  'KeyBank Business Cash Rewards Mastercard Cardmember Agreement',
  'https://online1.keybank.com/dcm/GetEdasDisclosure?action=special&bn=101&name=KeyBank+Business+CashBack+MasterCard+Cardholder+Agreement.xml&output=html_complete&pa=INST&pd=101&pg=CCA&sp=SBCR',
  'Financial/Management Information; Rates and Fees Table, as of November 29, 2026','2026-11-29','primary_source_pending_owner'),
 ('American Express','American Express® Business Line of Credit','amex-2026-commercial-credit-context',
  'Commercial underwriting considers company size, financial information, commercial bureau data and, for small business accounts, consumer bureau information.',
  'Company-wide commercial credit practice; context only, not a Business Line of Credit eligibility matrix.',
  'No product-specific bureau, score model, or numeric minimum is stated in this dated disclosure.',
  'American Express 2025-2026 Sustainability Disclosure',
  'https://s26.q4cdn.com/747928648/files/doc_downloads/2026/10/AXP_2025-2026_Sustainability-Disclosure.pdf',
  'Page 7, Fair Lending and Financing; 2026 disclosure','2026-10','primary_source_pending_owner'),
 ('Happy Money','Happy Money The Payoff Loan','happymoney-2026-inquiry-and-use',
  'The rate check is a soft inquiry; signing the loan agreement triggers a hard inquiry. Loan proceeds are limited to personal, family or household purposes.',
  'Happy Money lending partner disclosures in September 16, 2026 article; application process and use restrictions.',
  'Not a credit score cutoff; no exact hard-pull bureau or model given.',
  'The 2026 Credit Check-In by Happy Money',
  'https://happymoney.com/articles/credit-check-in-2026',
  'September 16, 2026, lending disclosure footnotes','2026-09-16','primary_source_pending_owner'),
 ('Happy Money','Happy Money The Payoff Loan','happymoney-2026-secondary-dti-history',
  'A dated third-party review reports a maximum DTI of 55% including housing and at least two years of credit history.',
  'Secondary reported personal loan requirements, not independently verified by a dated lender policy.',
  'Do not enforce secondary thresholds. Exact DTI methodology and history definition require primary evidence.',
  'Happy Money 2026 Personal Loan Review',
  'https://www.nerdwallet.com/personal-loans/reviews/happy-money-personal-loans',
  'Borrowing requirements, last updated July 27, 2026','2026-07-27','secondary_source_pending_owner')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,e.title,e.url,e.locator,DATE '2026-11-29',e.version_label,e.evidence_status
FROM evidence e JOIN public.lenders l ON l.name=e.lender JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status,evidence_status;
