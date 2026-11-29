-- New product evidence from Navy Federal's August 2026 business application,
-- October 2026 agreement and November 2, 2026 dated pricing. No activation.
INSERT INTO public.lender_products
(lender_id,name,product_type,official_url,amount_kind,pull_type,research_status,channel_scope,source_verified_on,published_apr_min,published_apr_max,apr_source_url,apr_as_of,product_note)
SELECT l.id,'Navy Federal GO BIZ Rewards Visa Credit Card','business_credit_card',
'https://www.navyfederal.org/services/business/credit-cards.html','credit_limit','unknown','partially_verified',
'Business Visa applications; August 2026 form allows new Visa applications and Visa increases, Mastercard increases only',
DATE '2026-11-29',16.90,18.00,'https://www.navyfederal.org/services/business/credit-cards.html',DATE '2026-11-02',
'Standard variable APR as of November 2, 2026. October 2026 agreement documents no annual fee, commercial use only, and personal liability for guarantors. No published exact credit score cutoff, limit or pull type verified. Application availability not guaranteed.'
FROM public.lenders l WHERE l.name='Navy Federal Credit Union'
ON CONFLICT (lender_id,name) DO NOTHING
RETURNING name;

WITH evidence(seed_key,criterion,scope,reason,title,url,locator,version_label) AS (VALUES
('nfcu-2026-gobiz-guarantor','Guarantors are personally liable for card transactions, interest and charges; consumer credit reports may be obtained for guarantors.','GO BIZ Rewards card agreement; obligations of guarantors','Agreement does not specify every applicant who must guarantee, exact credit bureau, model, or inquiry type. Keep as a note.','GO BIZ Rewards Credit Card Agreement and Disclosure','https://aec-content.navyfederal.org/content/dam/nfculibs/pdfs/business-solutions/nfcu_573b.pdf','Promise to Pay, section d; revision 573B (10-26)','2026-10'),
('nfcu-2026-gobiz-application-scope','August 2026 application form lists Visa as new or increase; Mastercard as increase only.','Multi-purpose business loan application form; card selection','Channel-specific form scope; not a universal approval or availability rule.','Navy Federal Multi-Purpose Business Loan Application','https://aec-content.navyfederal.org/content/dam/nfculibs/pdfs/business-solutions/nfcu_96b.pdf','Page 2, section C; form 96B (8-26)','2026-08'),
('nfcu-2026-gobiz-documents','Business application asks about current litigation, past-due taxes, prior bankruptcy, business obligations and owner details.','Multi-purpose business application; sections E and F','Questions are documentation requirements; no automatic denial or numeric threshold is stated.','Navy Federal Multi-Purpose Business Loan Application','https://aec-content.navyfederal.org/content/dam/nfculibs/pdfs/business-solutions/nfcu_96b.pdf','Pages 2 and 3, sections E and F; form 96B (8-26)','2026-08')
)
INSERT INTO public.source_review_candidates
(product_id,seed_key,criterion,scope,representable,not_enforced_reason,source_title,source_url,source_locator,verified_on,version_label)
SELECT p.id,e.seed_key,e.criterion,e.scope,false,e.reason,e.title,e.url,e.locator,DATE '2026-11-29',e.version_label
FROM evidence e JOIN public.lenders l ON l.name='Navy Federal Credit Union'
JOIN public.lender_products p ON p.lender_id=l.id AND p.name='Navy Federal GO BIZ Rewards Visa Credit Card'
ON CONFLICT (seed_key) DO NOTHING
RETURNING seed_key,review_status;
