-- Isolated synthetic fixture; run within transaction and roll back.
CREATE SCHEMA audit_population_fixture;
GRANT USAGE ON SCHEMA audit_population_fixture TO authenticated,service_role;
CREATE TABLE audit_population_fixture.profiles(id uuid PRIMARY KEY);
CREATE TABLE audit_population_fixture.clients(id uuid PRIMARY KEY);
CREATE TABLE audit_population_fixture.credit_reports(id uuid PRIMARY KEY,client_id uuid NOT NULL,document_id uuid NOT NULL,report_date date,report_type text,extraction_status text,extracted_at timestamptz,detected_provider text);
CREATE TABLE audit_population_fixture.tradelines(id uuid PRIMARY KEY,report_id uuid,client_id uuid,bureau text,creditor text,account_ref_last4 text,account_type text,is_open boolean,balance numeric,credit_limit numeric,needs_review boolean,source_page int,ownership_status text,opened_on date,reported_on date,ownership_source_page int,opened_source_page int,reported_source_page int);
CREATE TABLE audit_population_fixture.tradeline_metadata_reviews(id uuid PRIMARY KEY,report_id uuid,client_id uuid,report_date date,reviewed_at timestamptz,reviewed_by uuid);
CREATE TABLE audit_population_fixture.report_fields(id uuid PRIMARY KEY,report_id uuid,client_id uuid,bureau text,field_key text,value numeric,status text,needs_review boolean,confidence text,source_page int);
CREATE FUNCTION audit_population_fixture.is_client_staff(_uid uuid,_cid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT _uid='05300000-0000-4000-8000-000000000001'::uuid AND _cid='05300000-0000-4000-8000-000000000002'::uuid$$;
CREATE FUNCTION audit_population_fixture.has_perm(_uid uuid,_perm text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT _uid='05300000-0000-4000-8000-000000000001'::uuid AND _perm='can_edit_extractions'$$;
CREATE FUNCTION audit_population_fixture.audit_trigger() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NULL; END$$;
GRANT SELECT,UPDATE,INSERT ON ALL TABLES IN SCHEMA audit_population_fixture TO authenticated;
INSERT INTO audit_population_fixture.profiles VALUES('05300000-0000-4000-8000-000000000001');
INSERT INTO audit_population_fixture.clients VALUES('05300000-0000-4000-8000-000000000002');
INSERT INTO audit_population_fixture.credit_reports VALUES('05300000-0000-4000-8000-000000000003','05300000-0000-4000-8000-000000000002','05300000-0000-4000-8000-000000000004','2026-06-15','tri_merge','verified',now(),'smartcredit');
INSERT INTO audit_population_fixture.tradelines VALUES
 ('05300000-0000-4000-8000-000000000005','05300000-0000-4000-8000-000000000003','05300000-0000-4000-8000-000000000002','transunion','SYNTHETIC ONE','1111','revolving',true,500,1000,false,2,'individual','2024-01-01','2026-06-01',2,2,2),
 ('05300000-0000-4000-8000-000000000006','05300000-0000-4000-8000-000000000003','05300000-0000-4000-8000-000000000002','transunion','SYNTHETIC AU','2222','revolving',true,0,9000,false,2,'authorized_user','2024-01-01','2026-06-01',2,2,2);
INSERT INTO audit_population_fixture.tradeline_metadata_reviews SELECT id,report_id,client_id,'2026-06-15',now(),'05300000-0000-4000-8000-000000000001' FROM audit_population_fixture.tradelines;
INSERT INTO audit_population_fixture.report_fields VALUES
 ('05300000-0000-4000-8000-000000000007','05300000-0000-4000-8000-000000000003','05300000-0000-4000-8000-000000000002','transunion','total_tradelines',2,'verified',false,'high',1),
 ('05300000-0000-4000-8000-000000000008','05300000-0000-4000-8000-000000000003','05300000-0000-4000-8000-000000000002','transunion','open_tradelines',2,'verified',false,'high',1);
