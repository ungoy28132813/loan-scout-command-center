-- Run after the candidate constraint package and source staging (twice).
DO $test$
DECLARE
  r record;
  t text;
  mutation text;
  rejected integer := 0;
  constraint_name text;
BEGIN
  IF (SELECT count(*) FROM public.source_review_candidates)<>4
    OR (SELECT count(*) FROM public.source_review_candidates WHERE representable AND review_status='pending')<>2
    OR EXISTS (SELECT 1 FROM public.lender_rules)
  THEN RAISE EXCEPTION 'Unexpected candidate or active-rule counts'; END IF;
  FOR r IN SELECT seed_key,rule_key,product_id FROM public.source_review_candidates WHERE representable LOOP
    FOREACH mutation IN ARRAY ARRAY[
      'product_id = ''00000000-0000-0000-0000-000000000001''::uuid',
      'input_key = ''wrong_input''','text_threshold = ''wrong_version''',
      'threshold = 0','threshold = NULL','source_url = ''https://example.com/other''',
      'application_mode = ''joint''','requires_verified_facts = false',
      'bureau = ''experian''','score_model = ''FICO 8''','lookback_months = 6',
      'representable = false','evidence_status = ''secondary_source_pending_owner'''
    ] LOOP
      BEGIN
        EXECUTE format('UPDATE public.source_review_candidates SET %s WHERE seed_key=%L',mutation,r.seed_key);
        RAISE EXCEPTION 'Invalid candidate mutation accepted: %',mutation;
      EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS constraint_name = CONSTRAINT_NAME;
        IF constraint_name NOT IN ('src_coverage_20261201_chk','src_repr_chk') THEN RAISE; END IF;
        rejected:=rejected+1;
      END;
    END LOOP;
  END LOOP;
  IF rejected<>26 THEN RAISE EXCEPTION 'Unexpected candidate rejection count'; END IF;
END
$test$;
-- Synthetic authorization identity only; real authorization is not replaced in production.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('loan_scout.synthetic_actor',true),'')::uuid
$$;
CREATE OR REPLACE FUNCTION public.is_owner(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='00000000-0000-4000-8000-000000000001'::uuid
$$;
-- The real review RPC is exercised using only fixture rows and synthetic roles.
DO $test$
DECLARE
  c record;
  rid uuid;
  failed boolean;
BEGIN
  FOR c IN SELECT id FROM public.source_review_candidates WHERE representable LOOP
    PERFORM set_config('loan_scout.synthetic_actor','00000000-0000-4000-8000-000000000002',true);
    BEGIN
      PERFORM public.review_source_candidate(c.id,'approve_active');
      RAISE EXCEPTION 'Synthetic non-owner approval accepted';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Only the owner can review lender sources' THEN RAISE; END IF;
    END;
    PERFORM set_config('loan_scout.synthetic_actor','00000000-0000-4000-8000-000000000001',true);
    rid := public.review_source_candidate(c.id,'approve_active');
    IF rid IS NULL THEN RAISE EXCEPTION 'Synthetic owner approval returned no rule'; END IF;
  END LOOP;
END
$test$;
DO $test$
DECLARE
  r record;
  mutation text;
  constraint_name text;
  rejected integer:=0;
BEGIN
  IF (SELECT count(*) FROM public.lender_rules WHERE approval_status='active')<>2
    OR (SELECT count(*) FROM public.source_review_candidates WHERE review_status='approved_active')<>2
    OR EXISTS (SELECT 1 FROM public.source_review_candidates c
      WHERE c.review_status='approved_active' AND NOT EXISTS (
        SELECT 1 FROM public.lender_rules lr WHERE lr.id=c.resulting_rule_id
          AND lr.product_id=c.product_id AND lr.rule_key=c.rule_key AND lr.threshold=c.threshold
          AND lr.input_key=c.input_key AND lr.text_threshold=c.text_threshold
          AND lr.source_url=c.source_url AND lr.source_tier='verified_primary'
      ))
    OR (SELECT count(*) FROM public.source_review_candidates WHERE NOT representable)<>2
  THEN RAISE EXCEPTION 'Synthetic approval linkage or original note invariant failed'; END IF;
  FOR r IN SELECT id FROM public.lender_rules LOOP
    FOREACH mutation IN ARRAY ARRAY[
      'product_id = ''00000000-0000-0000-0000-000000000001''::uuid',
      'input_key = ''wrong_input''','text_threshold = ''wrong_version''',
      'threshold = 0','source_url = ''https://example.com/other''',
      'application_mode = ''joint''','requires_verified_facts = false',
      'bureau = ''experian''','score_model = ''FICO 8''','lookback_months = 6',
      'source_tier = ''secondary_source'''
    ] LOOP
      BEGIN
        EXECUTE format('UPDATE public.lender_rules SET %s WHERE id=%L',mutation,r.id);
        RAISE EXCEPTION 'Invalid rule mutation accepted: %',mutation;
      EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS constraint_name = CONSTRAINT_NAME;
        IF constraint_name <> 'lender_rules_coverage_20261201_chk' THEN RAISE; END IF;
        rejected:=rejected+1;
      END;
    END LOOP;
  END LOOP;
  IF rejected<>22 THEN RAISE EXCEPTION 'Unexpected rule rejection count'; END IF;
  IF has_function_privilege('anon','public.review_source_candidate(uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.review_source_candidate(uuid,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected review RPC grants'; END IF;
  RAISE NOTICE '48 scoped mutation rejections and two synthetic owner approvals passed';
END
$test$;
