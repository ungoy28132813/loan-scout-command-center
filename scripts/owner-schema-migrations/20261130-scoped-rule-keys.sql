-- OWNER-AUTHORIZED SQL PACKAGE, NOT A LOVABLE-MANAGED MIGRATION FILE.
-- Default is an isolated dry run. The apply flag is the sole permitted edit.
-- Reviewed base code: 7054119bd3e2a43fac2f9f089798c5d8515fe5f7.
-- Execute as ONE statement in the official project SQL connector.
-- Does not grant privileges, change RLS, modify approval RPC, or activate rules.
DO $migration$
DECLARE
  apply_changes constant boolean := false;
  old_rule_check constant text := 'CHECK ((rule_key = ANY (ARRAY[''min_score''::text, ''max_inquiries''::text, ''max_dti_pct''::text, ''min_open_tradelines''::text, ''min_months_since_bankruptcy''::text, ''max_utilization_pct''::text, ''min_months_in_business''::text, ''min_annual_revenue''::text, ''min_annual_income''::text, ''min_existing_product_months''::text, ''min_membership_months''::text, ''requires_direct_deposit''::text, ''max_late_payments''::text, ''max_delinquent_accounts''::text, ''max_collections''::text, ''max_chargeoffs''::text, ''min_banking_history_months''::text, ''min_average_monthly_deposits''::text, ''min_owner_share_pct''::text, ''allowed_states''::text, ''requires_personal_guarantee''::text, ''prosper_note_history''::text])))';
  old_src_check constant text := 'CHECK (((rule_key IS NULL) OR (rule_key = ANY (ARRAY[''min_score''::text, ''max_inquiries''::text, ''max_dti_pct''::text, ''min_open_tradelines''::text, ''min_months_since_bankruptcy''::text, ''max_utilization_pct''::text, ''min_months_in_business''::text, ''min_annual_revenue''::text, ''min_annual_income''::text, ''min_existing_product_months''::text, ''min_membership_months''::text, ''requires_direct_deposit''::text, ''max_late_payments''::text, ''max_delinquent_accounts''::text, ''max_collections''::text, ''max_chargeoffs''::text, ''min_banking_history_months''::text, ''min_average_monthly_deposits''::text, ''min_owner_share_pct''::text, ''allowed_states''::text, ''requires_personal_guarantee''::text, ''prosper_note_history''::text]))))';
  rule_keys constant text := $keys$rule_key IN ('min_score', 'max_inquiries', 'max_dti_pct', 'min_open_tradelines', 'min_months_since_bankruptcy', 'max_utilization_pct', 'min_months_in_business', 'min_annual_revenue', 'min_annual_income', 'min_existing_product_months', 'min_membership_months', 'requires_direct_deposit', 'max_late_payments', 'max_delinquent_accounts', 'max_collections', 'max_chargeoffs', 'min_banking_history_months', 'min_average_monthly_deposits', 'min_owner_share_pct', 'allowed_states', 'requires_personal_guarantee', 'prosper_note_history', 'sofi_personal_repeat_history', 'sofi_personal_employment', 'sofi_business_bank_account', 'amex_personal_active_card', 'amex_personal_offer', 'amex_personal_combined_exposure')$keys$;
  src_keys constant text := $keys$rule_key IS NULL OR rule_key IN ('min_score', 'max_inquiries', 'max_dti_pct', 'min_open_tradelines', 'min_months_since_bankruptcy', 'max_utilization_pct', 'min_months_in_business', 'min_annual_revenue', 'min_annual_income', 'min_existing_product_months', 'min_membership_months', 'requires_direct_deposit', 'max_late_payments', 'max_delinquent_accounts', 'max_collections', 'max_chargeoffs', 'min_banking_history_months', 'min_average_monthly_deposits', 'min_owner_share_pct', 'allowed_states', 'requires_personal_guarantee', 'prosper_note_history', 'sofi_personal_repeat_history', 'sofi_personal_employment', 'sofi_business_bank_account', 'amex_personal_active_card', 'amex_personal_offer', 'amex_personal_combined_exposure')$keys$;
  rule_scope constant text := $scope$(rule_key IS NULL OR rule_key NOT IN ('sofi_personal_repeat_history', 'sofi_personal_employment', 'sofi_business_bank_account', 'amex_personal_active_card', 'amex_personal_offer', 'amex_personal_combined_exposure') OR COALESCE((application_mode = 'individual' AND requires_verified_facts IS TRUE AND bureau IS NULL AND score_model IS NULL AND lookback_months IS NULL AND source_tier = 'verified_primary' AND (CASE rule_key
          WHEN 'sofi_personal_repeat_history' THEN product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid AND input_key = 'sofi_repeat_88a93b697b1b46bc862d0580079fe1f7' AND text_threshold = 'sofi_personal_2025_12' AND threshold = 3 AND source_url = 'https://www.sofi.com/eligibility-criteria/'
          WHEN 'sofi_personal_employment' THEN product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid AND input_key = 'sofi_employment_88a93b697b1b46bc862d0580079fe1f7' AND text_threshold = 'sofi_personal_2025_12' AND threshold = 90 AND source_url = 'https://www.sofi.com/eligibility-criteria/'
          WHEN 'sofi_business_bank_account' THEN product_id = 'a4a67bc0-332e-4272-8688-30298ea040bb'::uuid AND input_key = 'sofi_bank_a4a67bc0332e4272868830298ea040bb' AND text_threshold = 'sofi_business_2026_06' AND threshold = 1 AND source_url = 'https://www.sofi.com/eligibility-criteria/'
          WHEN 'amex_personal_active_card' THEN product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_active_card_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 1 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
          WHEN 'amex_personal_offer' THEN product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_offer_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 1 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
          WHEN 'amex_personal_combined_exposure' THEN product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_combined_exposure_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 2 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
          ELSE false END)), false))$scope$;
  src_scope constant text := $scope$(rule_key IS NULL OR rule_key NOT IN ('sofi_personal_repeat_history', 'sofi_personal_employment', 'sofi_business_bank_account', 'amex_personal_active_card', 'amex_personal_offer', 'amex_personal_combined_exposure') OR COALESCE((application_mode = 'individual' AND requires_verified_facts IS TRUE AND bureau IS NULL AND score_model IS NULL AND lookback_months IS NULL AND evidence_status = 'primary_source_pending_owner' AND (CASE rule_key
          WHEN 'sofi_personal_repeat_history' THEN product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid AND input_key = 'sofi_repeat_88a93b697b1b46bc862d0580079fe1f7' AND text_threshold = 'sofi_personal_2025_12' AND threshold = 3 AND source_url = 'https://www.sofi.com/eligibility-criteria/'
          WHEN 'sofi_personal_employment' THEN product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid AND input_key = 'sofi_employment_88a93b697b1b46bc862d0580079fe1f7' AND text_threshold = 'sofi_personal_2025_12' AND threshold = 90 AND source_url = 'https://www.sofi.com/eligibility-criteria/'
          WHEN 'sofi_business_bank_account' THEN product_id = 'a4a67bc0-332e-4272-8688-30298ea040bb'::uuid AND input_key = 'sofi_bank_a4a67bc0332e4272868830298ea040bb' AND text_threshold = 'sofi_business_2026_06' AND threshold = 1 AND source_url = 'https://www.sofi.com/eligibility-criteria/'
          WHEN 'amex_personal_active_card' THEN product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_active_card_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 1 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
          WHEN 'amex_personal_offer' THEN product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_offer_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 1 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
          WHEN 'amex_personal_combined_exposure' THEN product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_combined_exposure_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 2 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
          ELSE false END)), false))$scope$;
  a record;
  m text;
  t text;
  check_name text;
  rule_count bigint;
  source_count bigint;
  before_security text;
  after_security text;
  tested integer := 0;
BEGIN
  PERFORM set_config('lock_timeout','5s',true);
  IF apply_changes THEN
    LOCK TABLE public.lender_rules, public.source_review_candidates IN ACCESS EXCLUSIVE MODE NOWAIT;
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.lender_rules'::regclass AND conname='lender_rules_rule_key_check' AND convalidated) IS DISTINCT FROM old_rule_check
    OR (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.source_review_candidates'::regclass AND conname='src_rule_key_chk' AND convalidated) IS DISTINCT FROM old_src_check
    OR EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND conname IN ('lender_rules_scoped_20261130_chk','src_scoped_20261130_chk'))
    THEN RAISE EXCEPTION 'Baseline differs or migration already applied; stop and reconcile, do not rerun'; END IF;
  IF NOT (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass))
    OR md5(pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure)) <> '4389ec93b583670c1f31af17af38c62c'
    THEN RAISE EXCEPTION 'Owner approval or RLS baseline changed'; END IF;
  SELECT md5(jsonb_build_object(
    'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relrowsecurity,relforcerowsecurity,relowner,relacl) ORDER BY oid) FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)),
    'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p WHERE schemaname='public' AND tablename IN ('lender_rules','source_review_candidates')),
    'triggers',(SELECT jsonb_agg(jsonb_build_array(tgrelid,tgname,tgenabled,pg_get_triggerdef(oid)) ORDER BY tgrelid,tgname) FROM pg_trigger WHERE tgrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND NOT tgisinternal),
    'rpc',pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure),
    'rpc_acl',(SELECT proacl FROM pg_proc WHERE oid='public.review_source_candidate(uuid,text)'::regprocedure)
  )::text) INTO before_security;
  SELECT count(*) INTO rule_count FROM public.lender_rules;
  SELECT count(*) INTO source_count FROM public.source_review_candidates;

  -- Isolated temp copies include actual check constraints; no real records are copied.
  CREATE TEMP TABLE ls_rule_migration_test (LIKE public.lender_rules INCLUDING DEFAULTS INCLUDING CONSTRAINTS) ON COMMIT DROP;
  CREATE TEMP TABLE ls_src_migration_test (LIKE public.source_review_candidates INCLUDING DEFAULTS INCLUDING CONSTRAINTS) ON COMMIT DROP;
  EXECUTE 'ALTER TABLE pg_temp.ls_rule_migration_test ADD CONSTRAINT lender_rules_scoped_20261130_chk CHECK ' || rule_scope;
  EXECUTE 'ALTER TABLE pg_temp.ls_src_migration_test ADD CONSTRAINT src_scoped_20261130_chk CHECK ' || src_scope;
  EXECUTE 'ALTER TABLE pg_temp.ls_rule_migration_test DROP CONSTRAINT lender_rules_rule_key_check, ADD CONSTRAINT lender_rules_rule_key_check CHECK (' || rule_keys || ')';
  EXECUTE 'ALTER TABLE pg_temp.ls_src_migration_test DROP CONSTRAINT src_rule_key_chk, ADD CONSTRAINT src_rule_key_chk CHECK (' || src_keys || ')';

  FOR a IN SELECT * FROM (VALUES
      ('sofi_personal_repeat_history', '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid, 'sofi_repeat_88a93b697b1b46bc862d0580079fe1f7', 'sofi_personal_2025_12', 3::numeric, 'https://www.sofi.com/eligibility-criteria/', 'sofi-2025-personal-repeat-payment-history'),
      ('sofi_personal_employment', '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid, 'sofi_employment_88a93b697b1b46bc862d0580079fe1f7', 'sofi_personal_2025_12', 90::numeric, 'https://www.sofi.com/eligibility-criteria/', 'sofi-2025-personal-employment-alternatives'),
      ('sofi_business_bank_account', 'a4a67bc0-332e-4272-8688-30298ea040bb'::uuid, 'sofi_bank_a4a67bc0332e4272868830298ea040bb', 'sofi_business_2026_06', 1::numeric, 'https://www.sofi.com/eligibility-criteria/', 'sofi-sbl-2026-business-bank-account'),
      ('amex_personal_active_card', '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid, 'amex_personal_active_card_29086b08f3dc48b9ba73d2cf28a8dc9b', 'amex_personal_2026_10_23', 1::numeric, 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/', 'amex_personal_20261023_card'),
      ('amex_personal_offer', '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid, 'amex_personal_offer_29086b08f3dc48b9ba73d2cf28a8dc9b', 'amex_personal_2026_10_23', 1::numeric, 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/', 'amex_personal_20261023_offer'),
      ('amex_personal_combined_exposure', '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid, 'amex_personal_combined_exposure_29086b08f3dc48b9ba73d2cf28a8dc9b', 'amex_personal_2026_10_23', 2::numeric, 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/', 'amex_personal_20261023_exposure')
    ) v(rule_key,product_id,input_key,version_label,threshold,source_url,seed_key)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.lender_products p WHERE p.id=a.product_id) THEN
      RAISE EXCEPTION 'Expected product missing for %',a.rule_key;
    END IF;
    INSERT INTO pg_temp.ls_rule_migration_test(product_id,rule_key,input_key,text_threshold,threshold,source_url,source_title,source_tier,verified_on,application_mode,requires_verified_facts)
    VALUES(a.product_id,a.rule_key,a.input_key,a.version_label,a.threshold,a.source_url,'Synthetic test','verified_primary',current_date,'individual',true);
    INSERT INTO pg_temp.ls_src_migration_test(product_id,seed_key,criterion,scope,rule_key,input_key,text_threshold,threshold,source_url,source_title,verified_on,application_mode,requires_verified_facts,representable,evidence_status)
    VALUES(a.product_id,'synthetic-'||a.rule_key,'Synthetic test','Synthetic test',a.rule_key,a.input_key,a.version_label,a.threshold,a.source_url,'Synthetic test',current_date,'individual',true,true,'primary_source_pending_owner');
    tested := tested+2;
    FOREACH t IN ARRAY ARRAY['ls_rule_migration_test','ls_src_migration_test'] LOOP
      FOREACH m IN ARRAY ARRAY[
        'product_id = ''00000000-0000-0000-0000-000000000001''::uuid',
        'input_key = ''other_input''','text_threshold = ''wrong_version''',
        'threshold = threshold + 1','source_url = ''https://example.com/other''',
        'application_mode = ''joint''','requires_verified_facts = false',
        'bureau = ''experian''','score_model = ''FICO 8''','lookback_months = 1',
        'text_threshold = NULL','input_key = NULL',
        CASE WHEN t='ls_rule_migration_test' THEN 'source_tier = ''secondary_source''' ELSE 'evidence_status = ''secondary_source_pending_owner''' END,
        'rule_key = ''sofi_business_checking_history'''
      ] LOOP
        BEGIN
          EXECUTE format('UPDATE pg_temp.%I SET %s WHERE rule_key=%L',t,m,a.rule_key);
          RAISE EXCEPTION 'Invalid synthetic condition unexpectedly accepted: % / % / %',t,a.rule_key,m;
        EXCEPTION WHEN check_violation THEN
          GET STACKED DIAGNOSTICS check_name = CONSTRAINT_NAME;
          IF check_name NOT IN ('lender_rules_scoped_20261130_chk','src_scoped_20261130_chk','lender_rules_rule_key_check','src_rule_key_chk') THEN RAISE; END IF;
          tested := tested+1;
        END;
      END LOOP;
    END LOOP;
  END LOOP;

  -- Existing rule families and note-only rows must still work.
  INSERT INTO pg_temp.ls_rule_migration_test(product_id,rule_key,threshold,source_tier,source_title,source_url,verified_on)
  VALUES ('00000000-0000-0000-0000-000000000001','min_annual_income',1,'verified_primary','Synthetic legacy','https://example.com',current_date);
  INSERT INTO pg_temp.ls_src_migration_test(product_id,seed_key,criterion,scope,source_title,source_url,verified_on,representable)
  VALUES ('00000000-0000-0000-0000-000000000001','synthetic-null-note','Synthetic note','Synthetic scope','Synthetic legacy','https://example.com',current_date,false);
  tested := tested+2;
  IF tested <> 182 THEN RAISE EXCEPTION 'Unexpected synthetic assertion count: %',tested; END IF;
  IF apply_changes THEN
    -- New exact restrictions are installed before the allowlist is expanded.
    EXECUTE 'ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_scoped_20261130_chk CHECK ' || rule_scope;
    EXECUTE 'ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_scoped_20261130_chk CHECK ' || src_scope;
    EXECUTE 'ALTER TABLE public.lender_rules DROP CONSTRAINT lender_rules_rule_key_check, ADD CONSTRAINT lender_rules_rule_key_check CHECK (' || rule_keys || ')';
    EXECUTE 'ALTER TABLE public.source_review_candidates DROP CONSTRAINT src_rule_key_chk, ADD CONSTRAINT src_rule_key_chk CHECK (' || src_keys || ')';
    IF (SELECT count(*) FROM pg_constraint WHERE conrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND conname IN ('lender_rules_scoped_20261130_chk','src_scoped_20261130_chk','lender_rules_rule_key_check','src_rule_key_chk') AND convalidated) <> 4 THEN
      RAISE EXCEPTION 'Constraint validation incomplete';
    END IF;
  END IF;
  SELECT md5(jsonb_build_object(
    'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relrowsecurity,relforcerowsecurity,relowner,relacl) ORDER BY oid) FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)),
    'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p WHERE schemaname='public' AND tablename IN ('lender_rules','source_review_candidates')),
    'triggers',(SELECT jsonb_agg(jsonb_build_array(tgrelid,tgname,tgenabled,pg_get_triggerdef(oid)) ORDER BY tgrelid,tgname) FROM pg_trigger WHERE tgrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND NOT tgisinternal),
    'rpc',pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure),
    'rpc_acl',(SELECT proacl FROM pg_proc WHERE oid='public.review_source_candidate(uuid,text)'::regprocedure)
  )::text) INTO after_security;
  IF before_security IS DISTINCT FROM after_security OR rule_count <> (SELECT count(*) FROM public.lender_rules) OR source_count <> (SELECT count(*) FROM public.source_review_candidates) THEN
    RAISE EXCEPTION 'Security metadata or production row counts changed unexpectedly; transaction rolled back';
  END IF;
  RAISE NOTICE 'Scoped rule migration: apply=%, synthetic assertions=%, security unchanged',apply_changes,tested;
END
$migration$;
