BEGIN;
-- Synthetic isolated schema, run in a rollback transaction.
CREATE SCHEMA audit_app_link_fixture;
CREATE TABLE audit_app_link_fixture.funding_goals(id uuid PRIMARY KEY,client_id uuid NOT NULL);
CREATE TABLE audit_app_link_fixture.match_runs(id uuid PRIMARY KEY,client_id uuid NOT NULL,goal_id uuid);
CREATE TABLE audit_app_link_fixture.match_results(id uuid PRIMARY KEY,run_id uuid,client_id uuid NOT NULL,product_id uuid NOT NULL);
CREATE TABLE audit_app_link_fixture.applications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid NOT NULL,goal_id uuid,product_id uuid,match_result_id uuid,updated_by uuid,status text DEFAULT 'not_started',status_date timestamptz DEFAULT now());
INSERT INTO audit_app_link_fixture.funding_goals VALUES
('05500000-0000-4000-8000-000000000001','05500000-0000-4000-8000-000000000099'),
('05500000-0000-4000-8000-000000000002','05500000-0000-4000-8000-000000000099');
INSERT INTO audit_app_link_fixture.match_runs VALUES
('05500000-0000-4000-8000-000000000003','05500000-0000-4000-8000-000000000099','05500000-0000-4000-8000-000000000001');
INSERT INTO audit_app_link_fixture.match_results VALUES
('05500000-0000-4000-8000-000000000004','05500000-0000-4000-8000-000000000003','05500000-0000-4000-8000-000000000099','05500000-0000-4000-8000-000000000005');

-- New recommendation links cannot cross funding goals; historical unchanged links remain readable.
CREATE OR REPLACE FUNCTION audit_app_link_fixture.guard_application_links()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'audit_app_link_fixture'
AS $function$
DECLARE v_goal audit_app_link_fixture.funding_goals; v_match audit_app_link_fixture.match_results; v_run audit_app_link_fixture.match_runs;
BEGIN
  IF NEW.goal_id IS NOT NULL THEN
    SELECT * INTO v_goal FROM audit_app_link_fixture.funding_goals WHERE id = NEW.goal_id;
    IF NOT FOUND OR v_goal.client_id <> NEW.client_id THEN RAISE EXCEPTION 'Application goal must belong to the same client'; END IF;
  END IF;
  IF NEW.match_result_id IS NOT NULL THEN
    SELECT * INTO v_match FROM audit_app_link_fixture.match_results WHERE id = NEW.match_result_id;
    IF NOT FOUND OR v_match.client_id <> NEW.client_id THEN RAISE EXCEPTION 'Recommendation must belong to the same client'; END IF;
    IF NEW.product_id IS NOT NULL AND v_match.product_id <> NEW.product_id THEN RAISE EXCEPTION 'Recommendation and application products must match'; END IF;
    IF TG_OP = 'INSERT' OR NEW.match_result_id IS DISTINCT FROM OLD.match_result_id OR NEW.goal_id IS DISTINCT FROM OLD.goal_id OR NEW.product_id IS DISTINCT FROM OLD.product_id THEN
      SELECT * INTO v_run FROM audit_app_link_fixture.match_runs WHERE id=v_match.run_id;
      IF NOT FOUND OR NEW.goal_id IS NULL OR NEW.product_id IS NULL OR v_run.client_id IS DISTINCT FROM NEW.client_id OR v_run.goal_id IS DISTINCT FROM NEW.goal_id THEN RAISE EXCEPTION 'New recommendation link must match the exact client, product and funding goal'; END IF;
    END IF;
  END IF;
  NEW.updated_by := auth.uid();
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status_date = OLD.status_date THEN
    NEW.status_date := now();
  END IF;
  RETURN NEW;
END $function$;

CREATE TRIGGER guard_application_links BEFORE INSERT OR UPDATE ON audit_app_link_fixture.applications FOR EACH ROW EXECUTE FUNCTION audit_app_link_fixture.guard_application_links();
DO $$
DECLARE cid uuid:='05500000-0000-4000-8000-000000000099'; gid uuid:='05500000-0000-4000-8000-000000000001'; wrong_goal uuid:='05500000-0000-4000-8000-000000000002'; mid uuid:='05500000-0000-4000-8000-000000000004'; pid uuid:='05500000-0000-4000-8000-000000000005'; app uuid; rejected boolean;
BEGIN
 INSERT INTO audit_app_link_fixture.applications(client_id,goal_id,product_id,match_result_id) VALUES(cid,gid,pid,mid) RETURNING id INTO app;
 rejected:=false;
 BEGIN UPDATE audit_app_link_fixture.applications SET goal_id=wrong_goal WHERE id=app; EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Cross-goal link accepted'; END IF;
 rejected:=false;
 BEGIN INSERT INTO audit_app_link_fixture.applications(client_id,goal_id,product_id,match_result_id) VALUES(cid,NULL,pid,mid); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Missing goal link accepted'; END IF;
 rejected:=false;
 BEGIN INSERT INTO audit_app_link_fixture.applications(client_id,goal_id,product_id,match_result_id) VALUES(cid,gid,NULL,mid); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Missing product link accepted'; END IF;
 UPDATE audit_app_link_fixture.applications SET status='submitted' WHERE id=app;
 INSERT INTO audit_app_link_fixture.applications(client_id,goal_id,product_id) VALUES(cid,wrong_goal,pid);
 IF (SELECT count(*) FROM audit_app_link_fixture.applications)<>2 THEN RAISE EXCEPTION 'Unexpected fixture rows'; END IF;
END $$;

ROLLBACK;
