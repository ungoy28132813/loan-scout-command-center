BEGIN;
DO $$ BEGIN
 IF has_function_privilege('anon','public.save_match_run_atomic(uuid,uuid,text,text,jsonb,jsonb)','EXECUTE') OR has_function_privilege('anon','public.publish_snapshot_atomic(uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.save_match_run_atomic(uuid,uuid,text,text,jsonb,jsonb)','EXECUTE') OR NOT has_function_privilege('authenticated','public.publish_snapshot_atomic(uuid,uuid)','EXECUTE')
 OR EXISTS(SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('save_match_run_atomic','publish_snapshot_atomic') AND prosecdef)
 THEN RAISE EXCEPTION 'Unexpected atomic function privileges'; END IF;
END $$;
ROLLBACK;
