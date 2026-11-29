-- Run in a transaction, with migration 0050 rewritten from public. to audit_metadata_fixture.
-- This isolated schema contains synthetic rows only. It does not change production users, roles or policies.
CREATE SCHEMA audit_metadata_fixture;
GRANT USAGE ON SCHEMA audit_metadata_fixture TO authenticated, service_role;
CREATE TABLE audit_metadata_fixture.profiles(id uuid PRIMARY KEY);
CREATE TABLE audit_metadata_fixture.clients(id uuid PRIMARY KEY);
CREATE TABLE audit_metadata_fixture.credit_reports(
 id uuid PRIMARY KEY,client_id uuid NOT NULL REFERENCES audit_metadata_fixture.clients,
 document_id uuid NOT NULL,report_date date,report_type text NOT NULL,extraction_status text NOT NULL);
CREATE TABLE audit_metadata_fixture.tradelines(
 id uuid PRIMARY KEY,report_id uuid NOT NULL REFERENCES audit_metadata_fixture.credit_reports,
 client_id uuid NOT NULL REFERENCES audit_metadata_fixture.clients,bureau text NOT NULL,creditor text NOT NULL,
 account_ref_last4 text,account_type text,is_open boolean,balance numeric,credit_limit numeric,
 ownership_status text,opened_on date,reported_on date,ownership_source_page int,opened_source_page int,reported_source_page int,
 needs_review boolean NOT NULL);
CREATE TABLE audit_metadata_fixture.staff_permissions(user_id uuid PRIMARY KEY,client_id uuid,may_edit boolean);
CREATE FUNCTION audit_metadata_fixture.is_client_staff(_uid uuid,_cid uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=audit_metadata_fixture,pg_catalog
 AS $$ SELECT _uid=auth.uid() AND EXISTS(SELECT 1 FROM audit_metadata_fixture.staff_permissions WHERE user_id=_uid AND client_id=_cid) $$;
CREATE FUNCTION audit_metadata_fixture.has_perm(_uid uuid,_perm text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=audit_metadata_fixture,pg_catalog
 AS $$ SELECT _uid=auth.uid() AND _perm='can_edit_extractions' AND EXISTS(SELECT 1 FROM audit_metadata_fixture.staff_permissions WHERE user_id=_uid AND may_edit) $$;
CREATE FUNCTION audit_metadata_fixture.audit_trigger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
ALTER TABLE audit_metadata_fixture.tradelines ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_read ON audit_metadata_fixture.tradelines FOR SELECT TO authenticated
 USING (audit_metadata_fixture.is_client_staff(auth.uid(),client_id));
CREATE POLICY staff_update ON audit_metadata_fixture.tradelines FOR UPDATE TO authenticated
 USING (audit_metadata_fixture.is_client_staff(auth.uid(),client_id) AND audit_metadata_fixture.has_perm(auth.uid(),'can_edit_extractions'));
ALTER TABLE audit_metadata_fixture.credit_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_read ON audit_metadata_fixture.credit_reports FOR SELECT TO authenticated
 USING (audit_metadata_fixture.is_client_staff(auth.uid(),client_id));
CREATE POLICY staff_update ON audit_metadata_fixture.credit_reports FOR UPDATE TO authenticated
 USING (audit_metadata_fixture.is_client_staff(auth.uid(),client_id) AND audit_metadata_fixture.has_perm(auth.uid(),'can_edit_extractions'));
GRANT SELECT, UPDATE ON audit_metadata_fixture.tradelines,audit_metadata_fixture.credit_reports TO authenticated;
INSERT INTO audit_metadata_fixture.profiles VALUES('05000000-0000-4000-8000-000000000001'),('05000000-0000-4000-8000-000000000002'),('05000000-0000-4000-8000-000000000007');
INSERT INTO audit_metadata_fixture.clients VALUES('05000000-0000-4000-8000-000000000003');
INSERT INTO audit_metadata_fixture.staff_permissions VALUES
 ('05000000-0000-4000-8000-000000000001','05000000-0000-4000-8000-000000000003',true),
 ('05000000-0000-4000-8000-000000000007','05000000-0000-4000-8000-000000000003',false);
INSERT INTO audit_metadata_fixture.credit_reports VALUES
 ('05000000-0000-4000-8000-000000000005','05000000-0000-4000-8000-000000000003','05000000-0000-4000-8000-000000000004',DATE '2026-06-15','tri_merge','complete_unverified');
INSERT INTO audit_metadata_fixture.tradelines VALUES
 ('05000000-0000-4000-8000-000000000006','05000000-0000-4000-8000-000000000005','05000000-0000-4000-8000-000000000003','transunion','SYNTHETIC BANK','1111','revolving',true,500,1000,'individual',DATE '2024-01-01',DATE '2026-06-01',2,2,2,true);
