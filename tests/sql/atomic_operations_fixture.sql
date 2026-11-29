-- Isolated schema fixture. All statements run in a transaction that rolls back.
CREATE SCHEMA audit_atomic_fixture;
GRANT USAGE ON SCHEMA audit_atomic_fixture TO authenticated;
CREATE TABLE audit_atomic_fixture.funding_goals(id uuid PRIMARY KEY,client_id uuid NOT NULL);
CREATE TABLE audit_atomic_fixture.lender_products(id uuid PRIMARY KEY);
CREATE TABLE audit_atomic_fixture.match_runs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid NOT NULL,goal_id uuid REFERENCES audit_atomic_fixture.funding_goals,mode text,engine_version text,critical_warnings jsonb);
CREATE TABLE audit_atomic_fixture.match_results(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),run_id uuid REFERENCES audit_atomic_fixture.match_runs,client_id uuid NOT NULL,product_id uuid REFERENCES audit_atomic_fixture.lender_products,status text,suitability_score int,conditions jsonb,rank int);
CREATE TABLE audit_atomic_fixture.published_snapshots(id uuid PRIMARY KEY,client_id uuid NOT NULL,status text NOT NULL,needs_rereview boolean NOT NULL DEFAULT false,published_by uuid,published_at timestamptz);
CREATE FUNCTION audit_atomic_fixture.is_client_staff(_uid uuid,_cid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT _uid='05200000-0000-4000-8000-000000000001'::uuid AND _cid='05200000-0000-4000-8000-000000000002'::uuid$$;
CREATE FUNCTION audit_atomic_fixture.has_perm(_uid uuid,_perm text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT _uid='05200000-0000-4000-8000-000000000001'::uuid AND _perm IN ('can_run_matching','can_approve_publish')$$;
CREATE FUNCTION audit_atomic_fixture.reject_test_publication() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN IF NEW.status='published' AND NEW.id='05200000-0000-4000-8000-000000000008'::uuid THEN RAISE EXCEPTION 'Synthetic guard failure'; END IF; RETURN NEW; END$$;
CREATE TRIGGER reject_test_publication BEFORE UPDATE ON audit_atomic_fixture.published_snapshots FOR EACH ROW EXECUTE FUNCTION audit_atomic_fixture.reject_test_publication();
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA audit_atomic_fixture TO authenticated;
INSERT INTO audit_atomic_fixture.funding_goals VALUES('05200000-0000-4000-8000-000000000003','05200000-0000-4000-8000-000000000002'),('05200000-0000-4000-8000-000000000004','05200000-0000-4000-8000-000000000099');
INSERT INTO audit_atomic_fixture.lender_products VALUES('05200000-0000-4000-8000-000000000005');
INSERT INTO audit_atomic_fixture.published_snapshots(id,client_id,status,needs_rereview) VALUES
 ('05200000-0000-4000-8000-000000000006','05200000-0000-4000-8000-000000000002','published',false),
 ('05200000-0000-4000-8000-000000000007','05200000-0000-4000-8000-000000000002','draft',false),
 ('05200000-0000-4000-8000-000000000008','05200000-0000-4000-8000-000000000002','draft',false),
 ('05200000-0000-4000-8000-000000000009','05200000-0000-4000-8000-000000000002','draft',true),
 ('05200000-0000-4000-8000-000000000010','05200000-0000-4000-8000-000000000099','draft',false);
