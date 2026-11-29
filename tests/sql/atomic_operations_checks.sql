SELECT set_config('request.jwt.claim.sub','05200000-0000-4000-8000-000000000001',true),set_config('request.jwt.claims','{"sub":"05200000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE cid uuid:='05200000-0000-4000-8000-000000000002'; gid uuid:='05200000-0000-4000-8000-000000000003'; old_id uuid:='05200000-0000-4000-8000-000000000006'; good_id uuid:='05200000-0000-4000-8000-000000000007';
 good jsonb:='[{"product_id":"05200000-0000-4000-8000-000000000005","status":"needs_review","suitability_score":null,"conditions":{},"rank":1}]'; bad jsonb; rejected boolean; rid uuid; target uuid;
BEGIN
 rid:=audit_atomic_fixture.save_match_run_atomic(cid,gid,'strict','synthetic','[]',good);
 IF (SELECT count(*) FROM audit_atomic_fixture.match_runs WHERE id=rid)<>1 OR (SELECT count(*) FROM audit_atomic_fixture.match_results WHERE run_id=rid)<>1 THEN RAISE EXCEPTION 'Valid match run not persisted'; END IF;
 FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array('[]'::jsonb,good||good,jsonb_set(good,'{0,product_id}','"05200000-0000-4000-8000-000000000099"'),jsonb_set(good,'{0,rank}','1.5'),jsonb_set(good,'{0,suitability_score}','100'))) LOOP
  rejected:=false;
  BEGIN PERFORM audit_atomic_fixture.save_match_run_atomic(cid,gid,'strict','synthetic','[]',bad); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected OR (SELECT count(*) FROM audit_atomic_fixture.match_runs)<>1 THEN RAISE EXCEPTION 'Invalid run persisted'; END IF;
 END LOOP;
 rejected:=false;
 BEGIN PERFORM audit_atomic_fixture.save_match_run_atomic(cid,'05200000-0000-4000-8000-000000000004','strict','synthetic','[]',good); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Cross-client goal accepted'; END IF;
 FOREACH target IN ARRAY ARRAY['05200000-0000-4000-8000-000000000008'::uuid,'05200000-0000-4000-8000-000000000009'::uuid,'05200000-0000-4000-8000-000000000010'::uuid] LOOP
  rejected:=false;
  BEGIN PERFORM audit_atomic_fixture.publish_snapshot_atomic(cid,target); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected OR NOT EXISTS(SELECT 1 FROM audit_atomic_fixture.published_snapshots WHERE id=old_id AND status='published') THEN RAISE EXCEPTION 'Failed publication changed previous version'; END IF;
 END LOOP;
 PERFORM audit_atomic_fixture.publish_snapshot_atomic(cid,good_id);
 IF (SELECT count(*) FROM audit_atomic_fixture.published_snapshots WHERE client_id=cid AND status='published')<>1 OR NOT EXISTS(SELECT 1 FROM audit_atomic_fixture.published_snapshots WHERE id=good_id AND status='published' AND published_by=auth.uid()) THEN RAISE EXCEPTION 'Publication failed'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','05200000-0000-4000-8000-000000000099',true),set_config('request.jwt.claims','{"sub":"05200000-0000-4000-8000-000000000099","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE rejected boolean:=false; BEGIN
 BEGIN PERFORM audit_atomic_fixture.publish_snapshot_atomic('05200000-0000-4000-8000-000000000002','05200000-0000-4000-8000-000000000007'); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unauthorized publication'; END IF;
END $$;
RESET ROLE;
