-- CANDIDATE ONLY. NOT a managed migration. Do not execute through the live connector.
-- Run on an isolated database cloned from schema only, after reviewing migration reconciliation.
-- Before any production change use the managed deployment path; this file never edits its journal.
DO $migration$
DECLARE
  apply_changes constant boolean := false;
  rule_keys constant text := $keys$rule_key IN ('min_score', 'max_inquiries', 'max_dti_pct', 'min_open_tradelines', 'min_months_since_bankruptcy', 'max_utilization_pct', 'min_months_in_business', 'min_annual_revenue', 'min_annual_income', 'min_existing_product_months', 'min_membership_months', 'requires_direct_deposit', 'max_late_payments', 'max_delinquent_accounts', 'max_collections', 'max_chargeoffs', 'min_banking_history_months', 'min_average_monthly_deposits', 'min_owner_share_pct', 'allowed_states', 'requires_personal_guarantee', 'prosper_note_history', 'sofi_personal_repeat_history', 'sofi_personal_employment', 'sofi_business_bank_account', 'amex_personal_active_card', 'amex_personal_offer', 'amex_personal_combined_exposure', 'amex_personal_repeat_wait', 'bestegg_open_loan_count', 'bestegg_repeat_standing', 'bestegg_checking_account', 'amex_personal_min_request')$keys$;
  src_keys constant text := $keys$rule_key IS NULL OR rule_key IN ('min_score', 'max_inquiries', 'max_dti_pct', 'min_open_tradelines', 'min_months_since_bankruptcy', 'max_utilization_pct', 'min_months_in_business', 'min_annual_revenue', 'min_annual_income', 'min_existing_product_months', 'min_membership_months', 'requires_direct_deposit', 'max_late_payments', 'max_delinquent_accounts', 'max_collections', 'max_chargeoffs', 'min_banking_history_months', 'min_average_monthly_deposits', 'min_owner_share_pct', 'allowed_states', 'requires_personal_guarantee', 'prosper_note_history', 'sofi_personal_repeat_history', 'sofi_personal_employment', 'sofi_business_bank_account', 'amex_personal_active_card', 'amex_personal_offer', 'amex_personal_combined_exposure', 'amex_personal_repeat_wait', 'bestegg_open_loan_count', 'bestegg_repeat_standing', 'bestegg_checking_account', 'amex_personal_min_request')$keys$;
  rule_scope constant text := $scope$(rule_key IS DISTINCT FROM 'amex_personal_min_request' OR COALESCE((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_min_request_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 3500 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/' AND application_mode = 'individual' AND requires_verified_facts IS TRUE AND bureau IS NULL AND score_model IS NULL AND lookback_months IS NULL AND source_tier = 'verified_primary'),false))$scope$;
  src_scope constant text := $scope$(rule_key IS DISTINCT FROM 'amex_personal_min_request' OR COALESCE((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid AND input_key = 'amex_personal_min_request_29086b08f3dc48b9ba73d2cf28a8dc9b' AND text_threshold = 'amex_personal_2026_10_23' AND threshold = 3500 AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/' AND application_mode = 'individual' AND requires_verified_facts IS TRUE AND bureau IS NULL AND score_model IS NULL AND lookback_months IS NULL AND evidence_status = 'primary_source_pending_owner' AND representable IS TRUE),false))$scope$;
  expected record;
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
    -- Deliberately refuse direct application. Port the tested exact change to the
    -- official managed migration mechanism only after all 56 prior entries are reconciled.
    RAISE EXCEPTION 'Direct production apply disabled; managed migration required';
  END IF;
  FOR expected IN SELECT * FROM (VALUES
    ('lender_rules','lender_rules_rule_key_check','cdf7bc4bdf49fd974a140d8076cc679e'),
    ('lender_rules','lender_rules_guarantee_scope_chk','8a370da30d3ac3d0045ba7d0dfe5bf3d'),
    ('lender_rules','lender_rules_attested_util_scope_chk','3a53828c0897bf3abb152d05d100fd4a'),
    ('lender_rules','lender_rules_prosper_history_scope_chk','cdc55ac04377477b22091cbad126e5ff'),
    ('lender_rules','lender_rules_scoped_20261130_chk','c7a8fdedcf03d460c367ad4a5ed31885'),
    ('lender_rules','lender_rules_repeat_20261130_chk','f086b397d27650e1574efde0858f4737'),
    ('source_review_candidates','src_rule_key_chk','72744097a96da07a1c72648503c85597'),
    ('source_review_candidates','src_guarantee_scope_chk','93eeb8a47b707e971ac1c33fc18c6124'),
    ('source_review_candidates','src_attested_util_scope_chk','a62328b64d085e7ee350b7bbe58b3e83'),
    ('source_review_candidates','src_prosper_history_scope_chk','854ec6c022ea6844b2f41934aca1c961'),
    ('source_review_candidates','src_scoped_20261130_chk','349c1a30e8fd0c1f0de6274b7d0dde30'),
    ('source_review_candidates','src_repeat_20261130_chk','8f8bbe214098f2b6941755d2ed358c42')
  ) v(table_name, constraint_name, definition_hash)
  LOOP
    IF (SELECT md5(pg_get_constraintdef(oid)) FROM pg_constraint
        WHERE conrelid=format('public.%I',expected.table_name)::regclass
        AND conname=expected.constraint_name AND convalidated)
        IS DISTINCT FROM expected.definition_hash THEN
      RAISE EXCEPTION 'Baseline differs: %',expected.constraint_name;
    END IF;
  END LOOP;
  IF NOT (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN
      ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass))
    OR md5(pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure))
      <> '4389ec93b583670c1f31af17af38c62c'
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
  CREATE TEMP TABLE ls_amex_rule_test (LIKE public.lender_rules INCLUDING DEFAULTS INCLUDING CONSTRAINTS) ON COMMIT DROP;
  CREATE TEMP TABLE ls_amex_source_test (LIKE public.source_review_candidates INCLUDING DEFAULTS INCLUDING CONSTRAINTS) ON COMMIT DROP;
  EXECUTE 'ALTER TABLE pg_temp.ls_amex_rule_test ADD CONSTRAINT lender_rules_amex_request_20261201_chk CHECK ' || rule_scope;
  EXECUTE 'ALTER TABLE pg_temp.ls_amex_source_test ADD CONSTRAINT src_amex_request_20261201_chk CHECK ' || src_scope;
  EXECUTE 'ALTER TABLE pg_temp.ls_amex_rule_test DROP CONSTRAINT lender_rules_rule_key_check, ADD CONSTRAINT lender_rules_rule_key_check CHECK (' || rule_keys || ')';
  EXECUTE 'ALTER TABLE pg_temp.ls_amex_source_test DROP CONSTRAINT src_rule_key_chk, ADD CONSTRAINT src_rule_key_chk CHECK (' || src_keys || ')';
  INSERT INTO pg_temp.ls_amex_rule_test(product_id,rule_key,input_key,text_threshold,threshold,source_url,source_title,source_tier,verified_on,application_mode,requires_verified_facts)
  VALUES('29086b08-f3dc-48b9-ba73-d2cf28a8dc9b','amex_personal_min_request','amex_personal_min_request_29086b08f3dc48b9ba73d2cf28a8dc9b','amex_personal_2026_10_23',3500,'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','Synthetic test','verified_primary',current_date,'individual',true);
  INSERT INTO pg_temp.ls_amex_source_test(product_id,seed_key,criterion,scope,rule_key,input_key,text_threshold,threshold,source_url,source_title,verified_on,application_mode,requires_verified_facts,representable,evidence_status)
  VALUES('29086b08-f3dc-48b9-ba73-d2cf28a8dc9b','synthetic-amex-request','Synthetic test','Synthetic test','amex_personal_min_request','amex_personal_min_request_29086b08f3dc48b9ba73d2cf28a8dc9b','amex_personal_2026_10_23',3500,'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/','Synthetic test',current_date,'individual',true,true,'primary_source_pending_owner');
  tested := tested+2;
  FOREACH t IN ARRAY ARRAY['ls_amex_rule_test','ls_amex_source_test'] LOOP
    FOREACH m IN ARRAY ARRAY[
      'product_id = ''00000000-0000-0000-0000-000000000001''::uuid',
      'input_key = ''other_input''','text_threshold = ''wrong_version''',
      'threshold = 3499.99','threshold = 3500.01','threshold = NULL',
      'source_url = ''https://example.com/other''','application_mode = ''joint''',
      'requires_verified_facts = false','bureau = ''experian''','score_model = ''FICO 8''','lookback_months = 1',
      'text_threshold = NULL','input_key = NULL',
      CASE WHEN t='ls_amex_rule_test' THEN 'source_tier = ''secondary_source''' ELSE 'evidence_status = ''secondary_source_pending_owner''' END,
      'rule_key = ''synthetic_unknown_rule'''
    ] LOOP
      BEGIN
        EXECUTE format('UPDATE pg_temp.%I SET %s WHERE rule_key=%L',t,m,'amex_personal_min_request');
        RAISE EXCEPTION 'Invalid synthetic condition unexpectedly accepted: % / %',t,m;
      EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS check_name = CONSTRAINT_NAME;
        IF check_name NOT IN ('lender_rules_amex_request_20261201_chk','src_amex_request_20261201_chk','lender_rules_rule_key_check','src_rule_key_chk')
          AND NOT (t='ls_amex_source_test' AND m='threshold = NULL' AND check_name='src_repr_chk')
          THEN RAISE; END IF;
        tested := tested+1;
      WHEN not_null_violation THEN
        -- Existing NOT NULL constraints can reject the mutation before CHECK evaluation.
        GET STACKED DIAGNOSTICS check_name = COLUMN_NAME;
        IF t<>'ls_amex_rule_test' OR m<>'threshold = NULL' OR check_name<>'threshold'
          THEN RAISE; END IF;
        tested := tested+1;
      END;
    END LOOP;
  END LOOP;
  BEGIN
    UPDATE pg_temp.ls_amex_source_test SET representable=false WHERE rule_key='amex_personal_min_request';
    RAISE EXCEPTION 'Nonrepresentable candidate accepted';
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS check_name = CONSTRAINT_NAME;
    IF check_name <> 'src_amex_request_20261201_chk' THEN RAISE; END IF;
    tested := tested+1;
  END;
  INSERT INTO pg_temp.ls_amex_rule_test(product_id,rule_key,threshold,source_tier,source_title,source_url,verified_on)
  VALUES ('00000000-0000-0000-0000-000000000001','min_annual_income',1,'verified_primary','Synthetic legacy','https://example.com',current_date);
  INSERT INTO pg_temp.ls_amex_source_test(product_id,seed_key,criterion,scope,source_title,source_url,verified_on,representable)
  VALUES ('00000000-0000-0000-0000-000000000001','synthetic-null-note','Synthetic note','Synthetic scope','Synthetic legacy','https://example.com',current_date,false);
  tested := tested+2;
  IF tested <> 37 THEN RAISE EXCEPTION 'Unexpected synthetic assertion count: %',tested; END IF;
  SELECT md5(jsonb_build_object(
    'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relrowsecurity,relforcerowsecurity,relowner,relacl) ORDER BY oid) FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)),
    'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p WHERE schemaname='public' AND tablename IN ('lender_rules','source_review_candidates')),
    'triggers',(SELECT jsonb_agg(jsonb_build_array(tgrelid,tgname,tgenabled,pg_get_triggerdef(oid)) ORDER BY tgrelid,tgname) FROM pg_trigger WHERE tgrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND NOT tgisinternal),
    'rpc',pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure),
    'rpc_acl',(SELECT proacl FROM pg_proc WHERE oid='public.review_source_candidate(uuid,text)'::regprocedure)
  )::text) INTO after_security;
  IF before_security IS DISTINCT FROM after_security OR rule_count <> (SELECT count(*) FROM public.lender_rules)
    OR source_count <> (SELECT count(*) FROM public.source_review_candidates) THEN
    RAISE EXCEPTION 'Security or production row counts changed unexpectedly';
  END IF;
  RAISE NOTICE 'Amex request candidate dry run: % assertions; no production changes',tested;
END
$migration$;
