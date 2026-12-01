-- Migration candidate ONLY. Execute in isolated synthetic PostgreSQL through CI.
-- Port to the official managed migration path only after journal reconciliation.
-- No data writes, activation, or changes to the migration journal.
DO $coverage$
DECLARE
  t record;
  old_expression text;
  old_keys text[];
  expected_keys constant text[] := ARRAY[
    'allowed_states','amex_personal_active_card','amex_personal_combined_exposure',
    'amex_personal_offer','amex_personal_repeat_wait','bestegg_checking_account',
    'bestegg_open_loan_count','bestegg_repeat_standing','max_chargeoffs',
    'max_collections','max_delinquent_accounts','max_dti_pct','max_inquiries',
    'max_late_payments','max_utilization_pct','min_annual_income','min_annual_revenue',
    'min_average_monthly_deposits','min_banking_history_months','min_existing_product_months',
    'min_membership_months','min_months_in_business','min_months_since_bankruptcy',
    'min_open_tradelines','min_owner_share_pct','min_score','prosper_note_history',
    'requires_direct_deposit','requires_personal_guarantee','sofi_business_bank_account',
    'sofi_personal_employment','sofi_personal_repeat_history'
  ];
  exact_scope constant text := $scope$
    (rule_key IS DISTINCT FROM 'sba_express_for_profit' OR COALESCE((
      product_id = 'e88ff23b-ab75-4130-ad9c-36a87b327f42'::uuid
      AND input_key = 'sba_for_profit_e88ff23bab754130ad9c36a87b327f42'
      AND text_threshold = 'sba_13cfr120110a_2026_01'
      AND threshold = 1
      AND source_url = 'https://www.govinfo.gov/content/pkg/CFR-2026-title13-vol1/xhtml/CFR-2026-title13-vol1-part120-subpartA-subjectgroup-id663.html'
      AND application_mode = 'any'
      AND requires_verified_facts IS TRUE
      AND bureau IS NULL AND score_model IS NULL AND lookback_months IS NULL
      AND %TIER%
    ),false))
    AND
    (rule_key IS DISTINCT FROM 'amex_personal_min_request' OR COALESCE((
      product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid
      AND input_key = 'amex_personal_min_request_29086b08f3dc48b9ba73d2cf28a8dc9b'
      AND text_threshold = 'amex_personal_2026_10_23'
      AND threshold = 3500
      AND source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'
      AND application_mode = 'individual'
      AND requires_verified_facts IS TRUE
      AND bureau IS NULL AND score_model IS NULL AND lookback_months IS NULL
      AND %TIER%
    ),false))
  $scope$;
  security_before jsonb;
  security_after jsonb;
BEGIN
  PERFORM set_config('lock_timeout','5s',true);
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'Expected migration owner'; END IF;
  IF NOT (SELECT count(*)=2 AND bool_and(relrowsecurity)
    FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass))
    OR has_function_privilege('anon','public.review_source_candidate(uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.review_source_candidate(uuid,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected source review security baseline'; END IF;
  SELECT jsonb_build_object(
    'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relowner,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid)
      FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)),
    'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p
      WHERE schemaname='public' AND tablename IN ('lender_rules','source_review_candidates')),
    'triggers',(SELECT jsonb_agg(jsonb_build_array(tgrelid,tgname,tgenabled,pg_get_triggerdef(oid)) ORDER BY tgrelid,tgname)
      FROM pg_trigger WHERE tgrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND NOT tgisinternal),
    'rpc',pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure),
    'rpc_acl',(SELECT proacl FROM pg_proc WHERE oid='public.review_source_candidate(uuid,text)'::regprocedure)
  ) INTO security_before;
  FOR t IN SELECT * FROM (VALUES
    ('lender_rules','lender_rules_rule_key_check','lender_rules_coverage_20261201_chk','source_tier = ''verified_primary'''),
    ('source_review_candidates','src_rule_key_chk','src_coverage_20261201_chk','evidence_status = ''primary_source_pending_owner'' AND representable IS TRUE')
  ) v(table_name,key_check,scope_check,tier) LOOP
    SELECT pg_get_expr(conbin,conrelid) INTO old_expression FROM pg_constraint
      WHERE conrelid=format('public.%I',t.table_name)::regclass
        AND conname=t.key_check AND contype='c' AND convalidated;
    IF old_expression IS NULL THEN RAISE EXCEPTION 'Missing validated allowlist %',t.key_check; END IF;
    SELECT array_agg(DISTINCT m[1] ORDER BY m[1]) INTO old_keys
      FROM regexp_matches(old_expression,'''([a-z0-9_]+)''','g') m;
    IF old_keys IS DISTINCT FROM (SELECT array_agg(k ORDER BY k) FROM unnest(expected_keys) k)
    THEN RAISE EXCEPTION 'Prior rule key set differs: %',t.key_check; END IF;
    -- Scope must exist before the new key can be accepted. All earlier constraints remain.
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s)',
      t.table_name,t.scope_check,replace(exact_scope,'%TIER%',t.tier));
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I, ADD CONSTRAINT %I CHECK ((%s) OR rule_key IN (''sba_express_for_profit'',''amex_personal_min_request''))',
      t.table_name,t.key_check,t.key_check,old_expression);
  END LOOP;
  SELECT jsonb_build_object(
    'relations',(SELECT jsonb_agg(jsonb_build_array(oid,relowner,relacl,relrowsecurity,relforcerowsecurity) ORDER BY oid)
      FROM pg_class WHERE oid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)),
    'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p
      WHERE schemaname='public' AND tablename IN ('lender_rules','source_review_candidates')),
    'triggers',(SELECT jsonb_agg(jsonb_build_array(tgrelid,tgname,tgenabled,pg_get_triggerdef(oid)) ORDER BY tgrelid,tgname)
      FROM pg_trigger WHERE tgrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass) AND NOT tgisinternal),
    'rpc',pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure),
    'rpc_acl',(SELECT proacl FROM pg_proc WHERE oid='public.review_source_candidate(uuid,text)'::regprocedure)
  ) INTO security_after;
  IF security_before IS DISTINCT FROM security_after THEN RAISE EXCEPTION 'Unexpected security change'; END IF;
  RAISE NOTICE 'Two narrowly scoped new keys allowed; no activation or journal writes';
END
$coverage$;
