-- Candidate for managed source staging AFTER the exact scoped-key migration is applied.
-- Never execute on the live SQL connector. Requires a current source recheck and
-- reconciled managed history. Inserts pending candidates, never active rules.
DO $stage$
DECLARE
  e record;
  c public.source_review_candidates;
  before_active bigint;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'Expected migration owner'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.lender_rules'::regclass
      AND conname='lender_rules_coverage_20261201_chk' AND convalidated)
    OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.source_review_candidates'::regclass
      AND conname='src_coverage_20261201_chk' AND convalidated)
  THEN RAISE EXCEPTION 'Scoped key migration not present'; END IF;
  SELECT count(*) INTO before_active FROM public.lender_rules WHERE approval_status='active';
  FOR e IN SELECT * FROM (VALUES
    ('firstcitizens-2026-10-sba-program-eligibility',
     'e88ff23b-ab75-4130-ad9c-36a87b327f42'::uuid,
     'https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs',
     '2026-10-01',
     'firstcitizens-sba-for-profit-2026-engine-v1',
     'sba_express_for_profit',
     'sba_for_profit_'||replace('e88ff23b-ab75-4130-ad9c-36a87b327f42','-',''),
     'sba_13cfr120110a_2026_01',
     1::numeric,'any',
     '13 CFR 120.110(a), 2026 annual edition',
     'https://www.govinfo.gov/content/pkg/CFR-2026-title13-vol1/xhtml/CFR-2026-title13-vol1-part120-subpartA-subjectgroup-id663.html',
     'Section 120.110(a); lender program corroboration: First Citizens SBA Express article, October 26, 2026',
     'Non-profit businesses (for-profit subsidiaries are eligible)',
     'Actual SBA Express borrowing entity must be for-profit.',
     'First Citizens SBA Express program only; for-profit subsidiary exception preserved. Not a private lender credit cutoff.',
     '2026-01-01 annual edition; original effective date not asserted',
     DATE '2026-12-01'),
    ('amex_personal_20261023_min_request',
     '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid,
     'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/',
     'Last modified 2026-10-23; effective date not stated',
     'amex_personal_20261023_min_request-engine-v1',
     'amex_personal_min_request',
     'amex_personal_min_request_'||replace('29086b08-f3dc-48b9-ba73-d2cf28a8dc9b','-',''),
     'amex_personal_2026_10_23',
     3500::numeric,'individual',
     'American Express Personal Loans Terms and Conditions',
     'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/',
     'Fund Disbursement',
     'requested loan amount must be at least $3,500',
     'Requested principal must be at least $3,500.',
     'Actual individual personal loan request only; not a guaranteed approval amount.',
     'Last modified 2026-10-23; effective date not stated',
     DATE '2026-11-30')
  ) v(old_seed,product_id,old_url,old_version,new_seed,rule_key,input_key,text_threshold,
      threshold,application_mode,source_title,source_url,locator,excerpt,criterion,scope,version_label,verified_on)
  LOOP
    IF e.verified_on > (now() AT TIME ZONE 'UTC')::date
       OR now() > (e.verified_on::timestamp AT TIME ZONE 'UTC') + interval '180 days'
    THEN RAISE EXCEPTION 'Evidence outside review window: %',e.new_seed; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.source_review_candidates s
      WHERE s.seed_key=e.old_seed AND s.product_id=e.product_id AND s.source_url=e.old_url
        AND s.version_label=e.old_version AND NOT s.representable
        AND s.evidence_status='primary_source_pending_owner'
        AND s.review_status IN ('pending','kept_as_note'))
    THEN RAISE EXCEPTION 'Retained source identity differs: %',e.old_seed; END IF;
    IF EXISTS (SELECT 1 FROM public.lender_rules r WHERE r.product_id=e.product_id
      AND r.rule_key=e.rule_key AND r.approval_status='active')
    THEN RAISE EXCEPTION 'Already active: %',e.new_seed; END IF;
    INSERT INTO public.source_review_candidates
      (product_id,seed_key,criterion,scope,rule_key,input_key,text_threshold,threshold,
       source_title,source_url,source_locator,source_excerpt,version_label,verified_on,
       effective_date,stale_after_days,application_mode,requires_verified_facts,
       representable,evidence_status,review_status)
    VALUES (e.product_id,e.new_seed,e.criterion,e.scope,e.rule_key,e.input_key,e.text_threshold,
      e.threshold,e.source_title,e.source_url,e.locator,e.excerpt,e.version_label,e.verified_on,
      NULL,180,e.application_mode,true,true,'primary_source_pending_owner','pending')
    ON CONFLICT (seed_key) DO NOTHING;
    SELECT * INTO c FROM public.source_review_candidates WHERE seed_key=e.new_seed FOR UPDATE;
    IF c.product_id IS DISTINCT FROM e.product_id OR c.rule_key IS DISTINCT FROM e.rule_key
      OR c.input_key IS DISTINCT FROM e.input_key OR c.text_threshold IS DISTINCT FROM e.text_threshold
      OR c.threshold IS DISTINCT FROM e.threshold OR c.source_url IS DISTINCT FROM e.source_url
      OR c.source_title IS DISTINCT FROM e.source_title OR c.source_locator IS DISTINCT FROM e.locator
      OR c.source_excerpt IS DISTINCT FROM e.excerpt OR c.criterion IS DISTINCT FROM e.criterion
      OR c.scope IS DISTINCT FROM e.scope OR c.version_label IS DISTINCT FROM e.version_label
      OR c.verified_on IS DISTINCT FROM e.verified_on OR c.effective_date IS NOT NULL
      OR c.stale_after_days<>180 OR c.application_mode IS DISTINCT FROM e.application_mode
      OR NOT c.requires_verified_facts OR NOT c.representable OR c.bureau IS NOT NULL
      OR c.score_model IS NOT NULL OR c.lookback_months IS NOT NULL
      OR c.evidence_status<>'primary_source_pending_owner' OR c.review_status<>'pending'
      OR c.resulting_rule_id IS NOT NULL OR c.reviewed_at IS NOT NULL OR c.reviewed_by IS NOT NULL
    THEN RAISE EXCEPTION 'Staged candidate differs: %',e.new_seed; END IF;
  END LOOP;
  IF before_active <> (SELECT count(*) FROM public.lender_rules WHERE approval_status='active')
  THEN RAISE EXCEPTION 'Active rule count changed'; END IF;
  RAISE NOTICE 'Two exact pending candidates staged; no approval or active rule changes';
END
$stage$;
