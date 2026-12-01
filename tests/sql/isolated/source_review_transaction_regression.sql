-- SYNTHETIC fixture only: no production authentication, data, or connection.
-- Run after amex_request_schema_fixture.sql and the transaction candidate.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('loan_scout.synthetic_actor',true),'')::uuid
$$;
CREATE OR REPLACE FUNCTION public.is_owner(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='00000000-0000-4000-8000-000000000001'::uuid
$$;

INSERT INTO public.source_review_candidates
(id,product_id,seed_key,criterion,scope,rule_key,threshold,representable,source_title,source_url,verified_on,effective_date,evidence_status,stale_after_days)
SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
       ('00000000-0000-4000-9000-'||lpad(product::text,12,'0'))::uuid,
       'synthetic-'||n,'Synthetic income condition','Synthetic individual scope',
       'min_annual_income',10000,representable,'Synthetic source',url,
       (now() at time zone 'UTC')::date + age,
       CASE WHEN future_effective THEN (now() at time zone 'UTC')::date+1 ELSE NULL END,
       evidence,days
FROM (VALUES
 (101,1,true,'https://example.com/terms',0,false,'primary_source_pending_owner',180),
 (102,1,true,'https://example.com/terms',0,false,'primary_source_pending_owner',180),
 (103,2,true,'https://example.com/terms',-181,false,'primary_source_pending_owner',180),
 (104,3,true,'https://example.com/terms',1,false,'primary_source_pending_owner',180),
 (105,4,true,'https://example.com/terms',0,true,'primary_source_pending_owner',180),
 (106,5,true,'https://user:pass@example.com/terms',0,false,'primary_source_pending_owner',180),
 (107,6,true,'https://example.com/terms',0,false,'secondary_source_pending_owner',180),
 (108,7,false,'https://example.com/terms',0,false,'primary_source_pending_owner',180),
 (109,8,true,'https://example.com/terms',0,false,'primary_source_pending_owner',180),
 (110,9,true,'https://example.com/terms',0,false,'primary_source_pending_owner',0),
 (111,10,true,'https://example.com/terms',0,false,'primary_source_pending_owner',180)
) v(n,product,representable,url,age,future_effective,evidence,days);
UPDATE public.source_review_candidates SET effective_date='-infinity'::date
WHERE seed_key='synthetic-111';

SET ROLE authenticated;
SELECT set_config('loan_scout.synthetic_actor','00000000-0000-4000-8000-000000000002',false);
DO $test$
BEGIN
 BEGIN
  PERFORM public.review_source_candidate('00000000-0000-4000-8000-000000000101','approve_active');
  RAISE EXCEPTION 'Non-owner accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Only the owner can review lender sources' THEN RAISE; END IF;
 END;
END
$test$;
SELECT set_config('loan_scout.synthetic_actor','',false);
DO $test$
BEGIN
 BEGIN
  PERFORM public.review_source_candidate('00000000-0000-4000-8000-000000000101','approve_active');
  RAISE EXCEPTION 'Null actor accepted';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Only the owner can review lender sources' THEN RAISE; END IF;
 END;
END
$test$;
SELECT set_config('loan_scout.synthetic_actor','00000000-0000-4000-8000-000000000001',false);
SELECT public.review_source_candidate('00000000-0000-4000-8000-000000000101','approve_active');
DO $test$
DECLARE v record;
BEGIN
 FOR v IN SELECT * FROM (VALUES
  (102,'An active requirement already exists in this scope; reconcile explicitly'),
  (103,'Source review is due or the requirement is not yet effective'),
  (104,'Source review is due or the requirement is not yet effective'),
  (105,'Source review is due or the requirement is not yet effective'),
  (106,'Exact rule, criterion, scope and credential-free HTTPS source required'),
  (107,'Secondary sources cannot become verified engine rules'),
  (108,'This criterion cannot be enforced safely by the engine; keep it as a source note'),
  (110,'Source review is due or the requirement is not yet effective'),
  (111,'Source review is due or the requirement is not yet effective'),
  (101,'Candidate already reviewed')
 ) x(n,expected) LOOP
  BEGIN
   PERFORM public.review_source_candidate(('00000000-0000-4000-8000-'||lpad(v.n::text,12,'0'))::uuid,'approve_active');
   RAISE EXCEPTION 'Unexpected synthetic approval %',v.n;
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> v.expected THEN RAISE; END IF;
  END;
 END LOOP;
END
$test$;
SELECT public.review_source_candidate('00000000-0000-4000-8000-000000000109','approve_active');
SELECT public.review_source_candidate('00000000-0000-4000-8000-000000000103','keep_note');
SELECT public.review_source_candidate('00000000-0000-4000-8000-000000000107','reject');
RESET ROLE;

DO $test$
BEGIN
 IF (SELECT count(*) FROM public.lender_rules WHERE approval_status='active')<>2
   OR (SELECT count(*) FROM public.source_review_candidates WHERE review_status='approved_active')<>2
   OR (SELECT count(*) FROM public.source_review_candidates WHERE review_status='kept_as_note')<>1
   OR (SELECT count(*) FROM public.source_review_candidates WHERE review_status='rejected')<>1
   OR (SELECT count(*) FROM public.source_review_candidates WHERE review_status='pending')<>7
   OR EXISTS (
     SELECT 1 FROM public.source_review_candidates s
     WHERE s.review_status='approved_active' AND NOT EXISTS (
       SELECT 1 FROM public.lender_rules r WHERE r.id=s.resulting_rule_id AND r.product_id=s.product_id
       AND r.approval_status='active' AND r.source_tier='verified_primary'
     )
   )
   OR has_function_privilege('anon','public.review_source_candidate(uuid,text)','EXECUTE')
   OR NOT has_function_privilege('authenticated','public.review_source_candidate(uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Source review transaction invariant failed'; END IF;
END
$test$;
