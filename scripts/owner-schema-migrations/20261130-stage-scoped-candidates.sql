-- Stage exact source-review candidates only, after scoped-rule schema changes.
-- No direct approval, no session impersonation, no changes to existing notes.
-- Execute as one statement. Re-execution never reopens already-reviewed candidates.
DO $stage$
DECLARE
  a record;
  prior public.source_review_candidates%ROWTYPE;
  current_candidate public.source_review_candidates%ROWTYPE;
  active_before bigint;
  inserted integer := 0;
  n integer;
  target_seed text;
BEGIN
  IF (SELECT count(*) FROM pg_constraint WHERE convalidated AND
    ((conrelid='public.lender_rules'::regclass AND conname='lender_rules_scoped_20261130_chk') OR
     (conrelid='public.source_review_candidates'::regclass AND conname='src_scoped_20261130_chk'))) <> 2
    THEN RAISE EXCEPTION 'Scoped constraints not installed; stop'; END IF;
  IF md5(pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure)) <> '4389ec93b583670c1f31af17af38c62c'
    THEN RAISE EXCEPTION 'Approval RPC changed; review required'; END IF;
  SELECT count(*) INTO active_before FROM public.lender_rules WHERE approval_status='active';

  FOR a IN SELECT * FROM (VALUES
      ('sofi_personal_repeat_history','88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid,'sofi_repeat_88a93b697b1b46bc862d0580079fe1f7','sofi_personal_2025_12',3::numeric,'https://www.sofi.com/eligibility-criteria/','sofi-2025-personal-repeat-payment-history','2025-12 (month precision)','Individual additional personal-loan application; all existing loans and complete verified payment history.'),
      ('sofi_personal_employment','88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid,'sofi_employment_88a93b697b1b46bc862d0580079fe1f7','sofi_personal_2025_12',90::numeric,'https://www.sofi.com/eligibility-criteria/','sofi-2025-personal-employment-alternatives','2025-12 (month precision)','Individual personal-loan application; employment or qualifying offer path; lender-discretionary income unknown unless assessed.'),
      ('sofi_business_bank_account','a4a67bc0-332e-4272-8688-30298ea040bb'::uuid,'sofi_bank_a4a67bc0332e4272868830298ea040bb','sofi_business_2026_06',1::numeric,'https://www.sofi.com/eligibility-criteria/','sofi-sbl-2026-business-bank-account','2026-06 (month precision)','Offer-based business product; verified business banking account presence, not a generic checking-history rule.'),
      ('amex_personal_active_card','29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid,'amex_personal_active_card_29086b08f3dc48b9ba73d2cf28a8dc9b','amex_personal_2026_10_23',1::numeric,'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','amex_personal_20261023_card','Last modified 2026-10-23; effective date not stated','Individual offer-specific personal-loan application; current active American Express Card.'),
      ('amex_personal_offer','29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid,'amex_personal_offer_29086b08f3dc48b9ba73d2cf28a8dc9b','amex_personal_2026_10_23',1::numeric,'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','amex_personal_20261023_offer','Last modified 2026-10-23; effective date not stated','Individual offer-specific personal loan; staff must confirm a current lender offer; continuing eligibility remains separate.'),
      ('amex_personal_combined_exposure','29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid,'amex_personal_combined_exposure_29086b08f3dc48b9ba73d2cf28a8dc9b','amex_personal_2026_10_23',2::numeric,'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','amex_personal_20261023_exposure','Last modified 2026-10-23; effective date not stated','Individual offer-specific personal loan; complete combined active Amex personal/business loan count after proposed funding; no assumed payoff.')
    ) v(rule_key,product_id,input_key,rule_version,threshold,source_url,old_seed,source_version,extra_scope)
  LOOP
    SELECT * INTO STRICT prior FROM public.source_review_candidates WHERE seed_key=a.old_seed;
    IF prior.product_id IS DISTINCT FROM a.product_id OR prior.source_url IS DISTINCT FROM a.source_url
      OR prior.version_label IS DISTINCT FROM a.source_version OR prior.evidence_status <> 'primary_source_pending_owner'
      OR prior.review_status <> 'kept_as_note' OR prior.representable
      OR prior.verified_on > current_date OR prior.verified_on < current_date - prior.stale_after_days
      OR prior.stale_after_days <= 0
      THEN RAISE EXCEPTION 'Original note changed or is stale: %',a.old_seed; END IF;
    target_seed := a.old_seed || '-engine-v1';
    IF NOT EXISTS (SELECT 1 FROM public.source_review_candidates WHERE seed_key=target_seed)
      AND EXISTS (SELECT 1 FROM public.lender_rules WHERE product_id=a.product_id AND rule_key=a.rule_key AND approval_status='active')
      THEN RAISE EXCEPTION 'Active rule already exists for %',a.rule_key; END IF;

    INSERT INTO public.source_review_candidates
      (product_id,seed_key,criterion,scope,rule_key,threshold,text_threshold,input_key,application_mode,
       requires_verified_facts,representable,source_title,source_url,source_locator,source_excerpt,
       version_label,verified_on,effective_date,stale_after_days,evidence_status)
    VALUES
      (prior.product_id,target_seed,prior.criterion,prior.scope || ' ' || a.extra_scope,a.rule_key,a.threshold,
       a.rule_version,a.input_key,'individual',true,true,prior.source_title,prior.source_url,prior.source_locator,
       prior.source_excerpt,prior.version_label,prior.verified_on,prior.effective_date,prior.stale_after_days,'primary_source_pending_owner')
    ON CONFLICT(seed_key) DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    inserted := inserted+n;

    SELECT * INTO STRICT current_candidate FROM public.source_review_candidates WHERE seed_key=target_seed;
    IF current_candidate.product_id IS DISTINCT FROM a.product_id
      OR current_candidate.rule_key IS DISTINCT FROM a.rule_key
      OR current_candidate.threshold IS DISTINCT FROM a.threshold
      OR current_candidate.text_threshold IS DISTINCT FROM a.rule_version
      OR current_candidate.input_key IS DISTINCT FROM a.input_key
      OR current_candidate.source_url IS DISTINCT FROM a.source_url
      OR current_candidate.version_label IS DISTINCT FROM a.source_version
      OR current_candidate.application_mode <> 'individual'
      OR NOT current_candidate.requires_verified_facts OR NOT current_candidate.representable
      OR current_candidate.evidence_status <> 'primary_source_pending_owner'
      THEN RAISE EXCEPTION 'Conflicting staged candidate: %',target_seed; END IF;
  END LOOP;
  IF active_before <> (SELECT count(*) FROM public.lender_rules WHERE approval_status='active')
    THEN RAISE EXCEPTION 'Active rules changed during staging; rollback'; END IF;
  RAISE NOTICE 'Six exact candidates checked; newly inserted=%; no rules activated',inserted;
END
$stage$;
