-- New dated application guidance and secondary score evidence, no active rules.
WITH evidence(lender,product,seed_key,criterion,scope,reason,title,url,locator,version_label,tier) AS (VALUES
 ('SoFi','SoFi Personal Loan','sofi-2026-application-pull-and-individual-income',
 'Initial rate check uses a soft inquiry; proceeding with the selected loan requires a full credit report inquiry. Individual applicants use individual income; a co-borrower is needed to consider both incomes.',
 'Personal Loan help center page, updated approximately June 2026 (visible five-month update on November 29).',
 'Application process and income scope, not an exact numeric credit threshold or bureau.',
 'Eligibility & Applying for a SoFi Personal Loan','https://support.sofi.com/hc/en-us/articles/eligibility-applying-for-a-sofi-personal-loan',
 'Will checking my rate affect my credit score?; Can I include household income?', '2026-06 (relative update)','primary_source_pending_owner'),
 ('Best Egg','Best Egg Personal Loan','best-egg-2026-wsj-personal-loan-score',
 'Third-party review reports a minimum score of 600 and soft rate-check inquiry; income and credit history also considered.',
 'WSJ Buy Side review published November 2026; personal loan, exact scoring model and bureau not stated.',
 'Secondary source; exact score version, bureau and channel applicability unestablished. Cannot become verified underwriting rule.',
 'Best Egg Personal Loans Review 2026','https://www.wsj.com/buyside/personal-finance/personal-loans/best-egg-personal-loans-review',
 'Minimum score and application eligibility discussion', '2026-11','secondary_source_pending_owner')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label,evidence_status)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,e.title,e.url,e.locator,DATE '2026-11-29',e.version_label,e.tier
FROM evidence e JOIN public.lenders l ON l.name=e.lender JOIN public.lender_products p ON p.lender_id=l.id AND p.name=e.product
ON CONFLICT(seed_key) DO NOTHING RETURNING seed_key,review_status;
-- Preserve identity discovery without inventing a credit product.
UPDATE public.lenders SET notes=concat_ws(E'\n',nullif(notes,''),'2026-03-31 SEC subsidiary exhibit identifies My Apex Card, Inc. within Pinnacle Financial Partners. No dated product underwriting or consumer application channel verified. Source: https://www.sec.gov/Archives/edgar/data/2082866/000208286626000043/a211-orgchartofsubsidiarie.htm')
WHERE name='My Apex Card' AND coalesce(notes,'') NOT LIKE '%2026-03-31 SEC subsidiary exhibit%';
