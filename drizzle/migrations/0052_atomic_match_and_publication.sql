-- Atomic staff operations, retaining existing RLS and publication guards.
CREATE FUNCTION public.save_match_run_atomic(
 _client_id uuid, _goal_id uuid, _mode text, _engine_version text,
 _critical_warnings jsonb, _results jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_catalog AS $fn$
DECLARE run_id uuid; expected_count int; inserted_count int;
BEGIN
 IF NOT coalesce(public.is_client_staff(auth.uid(),_client_id),false)
 OR NOT coalesce(public.has_perm(auth.uid(),'can_run_matching'),false) THEN
  RAISE EXCEPTION 'Matching permission required';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.funding_goals WHERE id=_goal_id AND client_id=_client_id) THEN
  RAISE EXCEPTION 'Funding goal must belong to this client';
 END IF;
 IF _mode IS NULL OR _mode NOT IN ('strict','expanded') OR coalesce(length(trim(_engine_version)),0) NOT BETWEEN 1 AND 40
 OR jsonb_typeof(_critical_warnings) IS DISTINCT FROM 'array'
 OR jsonb_typeof(_results) IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Invalid match run';
 END IF;
 expected_count:=jsonb_array_length(_results);
 IF expected_count NOT BETWEEN 1 AND 500 OR EXISTS(SELECT 1 FROM jsonb_array_elements(_critical_warnings) v WHERE jsonb_typeof(v) <> 'string') THEN
  RAISE EXCEPTION 'Invalid match run size or warnings';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_results) v WHERE jsonb_typeof(v) <> 'object') THEN
  RAISE EXCEPTION 'Invalid result structure';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_results) v
  WHERE NOT (v ?& ARRAY['product_id','status','suitability_score','conditions','rank'])
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(v) k WHERE k NOT IN ('product_id','status','suitability_score','conditions','rank'))
  OR v->>'product_id' IS NULL OR v->>'status' IS NULL
  OR v->>'status' NOT IN ('potential_match','needs_review','does_not_meet_published')
  OR jsonb_typeof(v->'conditions') IS DISTINCT FROM 'object'
  OR jsonb_typeof(v->'rank') IS DISTINCT FROM 'number'
  OR (v->>'rank')::numeric <> trunc((v->>'rank')::numeric)
  OR (v->>'rank')::numeric NOT BETWEEN 1 AND expected_count
  OR (v->>'status'='needs_review' AND v->>'suitability_score' IS NOT NULL)
  OR (v->>'suitability_score' IS NOT NULL AND
   (jsonb_typeof(v->'suitability_score') <> 'number' OR
   (v->>'suitability_score')::numeric <> trunc((v->>'suitability_score')::numeric) OR
   (v->>'suitability_score')::numeric NOT BETWEEN 0 AND 100))) THEN
  RAISE EXCEPTION 'Invalid result fields';
 END IF;
 IF (SELECT count(DISTINCT (v->>'product_id')::uuid) FROM jsonb_array_elements(_results) v) <> expected_count
 OR (SELECT count(DISTINCT (v->>'rank')::int) FROM jsonb_array_elements(_results) v) <> expected_count THEN
  RAISE EXCEPTION 'Duplicate product or rank';
 END IF;
 INSERT INTO public.match_runs(client_id,goal_id,mode,engine_version,critical_warnings)
 VALUES(_client_id,_goal_id,_mode,_engine_version,_critical_warnings) RETURNING id INTO run_id;
 INSERT INTO public.match_results(run_id,client_id,product_id,status,suitability_score,conditions,rank)
 SELECT run_id,_client_id,(v->>'product_id')::uuid,v->>'status',(v->>'suitability_score')::int,v->'conditions',(v->>'rank')::int
 FROM jsonb_array_elements(_results) v;
 GET DIAGNOSTICS inserted_count=ROW_COUNT;
 IF inserted_count<>expected_count THEN RAISE EXCEPTION 'Incomplete match run'; END IF;
 RETURN run_id;
END $fn$;
REVOKE ALL ON FUNCTION public.save_match_run_atomic(uuid,uuid,text,text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_match_run_atomic(uuid,uuid,text,text,jsonb,jsonb) TO authenticated;

CREATE FUNCTION public.publish_snapshot_atomic(_client_id uuid,_snapshot_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_catalog AS $fn$
DECLARE target public.published_snapshots; changed int;
BEGIN
 IF NOT coalesce(public.is_client_staff(auth.uid(),_client_id),false)
 OR NOT coalesce(public.has_perm(auth.uid(),'can_approve_publish'),false) THEN
  RAISE EXCEPTION 'Publication permission required';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('loan-scout-publication:'||_client_id::text,0));
 SELECT * INTO target FROM public.published_snapshots WHERE id=_snapshot_id AND client_id=_client_id FOR UPDATE;
 IF NOT FOUND OR target.status NOT IN ('draft','scheduled') OR target.needs_rereview THEN
  RAISE EXCEPTION 'Current reviewed draft required';
 END IF;
 UPDATE public.published_snapshots SET status='superseded' WHERE client_id=_client_id AND status='published';
 UPDATE public.published_snapshots SET status='published',published_by=auth.uid(),published_at=now(),needs_rereview=false
 WHERE id=_snapshot_id AND client_id=_client_id AND status IN ('draft','scheduled') AND NOT needs_rereview;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>1 THEN RAISE EXCEPTION 'Publication failed; prior snapshot retained'; END IF;
END $fn$;
REVOKE ALL ON FUNCTION public.publish_snapshot_atomic(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.publish_snapshot_atomic(uuid,uuid) TO authenticated;
