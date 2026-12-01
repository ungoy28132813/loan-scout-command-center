-- Stage dated criteria only after the four exact scoped constraints are installed
-- and the tested engine is synchronized and verified. No direct activation.
DO $stage$
DECLARE
  a record;
  prior public.source_review_candidates%ROWTYPE;
  saved public.source_review_candidates%ROWTYPE;
  active_before bigint;
  inserted integer := 0;
  n integer;
  target_seed text;
BEGIN
  IF (SELECT count(*) FROM pg_constraint WHERE convalidated AND
    ((conrelid='public.lender_rules'::regclass AND conname='lender_rules_repeat_20261130_chk') OR
     (conrelid='public.source_review_candidates'::regclass AND conname='src_repeat_20261130_chk'))) <> 2
    THEN RAISE EXCEPTION 'Repeat scope constraints not installed; stop'; END IF;
  IF md5(pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure)) <> '4389ec93b583670c1f31af17af38c62c'
    THEN RAISE EXCEPTION 'Owner approval function changed; stop'; END IF;
  SELECT count(*) INTO active_before FROM public.lender_rules WHERE approval_status='active';
  FOR a IN SELECT * FROM (VALUES
      ('amex_personal_repeat_wait','29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid,'amex_personal_repeat_wait','amex_repeat_2026_10_23',60::numeric,'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','amex_personal_20261023_repeat','Last modified 2026-10-23; effective date not stated','Individual personal-loan application after prior acceptance; completed days since most recent signing plus a new pre-approved offer. No prior acceptance means the repeat condition is not applicable.'),
      ('bestegg_open_loan_count','bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid,'bestegg_open_loan_count','bestegg_repeat_2025_11_21',2::numeric,'https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan','bestegg-2025-11-repeat-loan-count','2025-11-21','Individual application for an additional open loan; verified complete existing count plus one proposed loan. No assumed refinancing or payoff.'),
      ('bestegg_repeat_standing','bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid,'bestegg_repeat_standing','bestegg_repeat_2025_11_21',1::numeric,'https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan','bestegg-2025-11-repeat-loan-standing','2025-11-21','Second simultaneous loan only; verified complete existing loan count, and Best Egg-confirmed good standing and positive payment history; no invented minimum payments.'),
      ('bestegg_checking_account','bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid,'bestegg_checking_account','bestegg_apply_2025_12_04',1::numeric,'https://support.bestegg.com/hc/en-us/articles/360020629712-What-are-the-requirements-to-apply-for-a-loan','bestegg-2025-12-checking-account','2025-12-04','Individual application preparation only; confirm verifiable personal checking account with routing capability without collecting account or routing numbers.')
    ) v(rule_key,product_id,input_key,rule_version,threshold,source_url,old_seed,source_version,extra_scope)
  LOOP
    SELECT * INTO STRICT prior FROM public.source_review_candidates WHERE seed_key=a.old_seed;
    IF prior.product_id IS DISTINCT FROM a.product_id OR prior.source_url IS DISTINCT FROM a.source_url
      OR prior.version_label IS DISTINCT FROM a.source_version OR prior.evidence_status <> 'primary_source_pending_owner'
      OR prior.review_status NOT IN ('kept_as_note','pending') OR prior.representable
      OR prior.verified_on > current_date OR prior.verified_on < current_date - LEAST(prior.stale_after_days,30)
      OR prior.stale_after_days <= 0
      THEN RAISE EXCEPTION 'Original evidence changed or stale: %',a.old_seed; END IF;
    target_seed := a.old_seed || '-engine-v2';
    IF NOT EXISTS(SELECT 1 FROM public.source_review_candidates WHERE seed_key=target_seed)
      AND EXISTS(SELECT 1 FROM public.lender_rules WHERE product_id=a.product_id AND rule_key=a.rule_key AND approval_status='active')
      THEN RAISE EXCEPTION 'Existing active rule for %',a.rule_key; END IF;
    INSERT INTO public.source_review_candidates
      (product_id,seed_key,criterion,scope,rule_key,threshold,text_threshold,input_key,application_mode,
       requires_verified_facts,representable,source_title,source_url,source_locator,source_excerpt,
       version_label,verified_on,effective_date,stale_after_days,evidence_status)
    VALUES
      (prior.product_id,target_seed,prior.criterion,prior.scope || ' ' || a.extra_scope,a.rule_key,a.threshold,
       a.rule_version,a.input_key,'individual',true,true,prior.source_title,prior.source_url,prior.source_locator,
       prior.source_excerpt,prior.version_label,prior.verified_on,prior.effective_date,LEAST(prior.stale_after_days,30),'primary_source_pending_owner')
    ON CONFLICT(seed_key) DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    inserted := inserted+n;
    SELECT * INTO STRICT saved FROM public.source_review_candidates WHERE seed_key=target_seed;
    IF saved.product_id IS DISTINCT FROM a.product_id OR saved.rule_key IS DISTINCT FROM a.rule_key
      OR saved.threshold IS DISTINCT FROM a.threshold OR saved.text_threshold IS DISTINCT FROM a.rule_version
      OR saved.input_key IS DISTINCT FROM a.input_key OR saved.source_url IS DISTINCT FROM a.source_url
      OR saved.version_label IS DISTINCT FROM a.source_version OR saved.application_mode <> 'individual'
      OR NOT saved.requires_verified_facts OR NOT saved.representable OR saved.evidence_status <> 'primary_source_pending_owner'
      THEN RAISE EXCEPTION 'Existing candidate mismatch: %',target_seed; END IF;
  END LOOP;
  IF active_before <> (SELECT count(*) FROM public.lender_rules WHERE approval_status='active')
    THEN RAISE EXCEPTION 'Active rule count changed during staging; rollback'; END IF;
  RAISE NOTICE 'Four candidates checked; newly inserted=%; none activated',inserted;
END
$stage$;
