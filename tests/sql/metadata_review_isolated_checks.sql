-- Run after isolated setup and rewritten migration, in the same transaction.
CREATE TEMP TABLE metadata_test_expected(payload jsonb) ON COMMIT DROP;
INSERT INTO metadata_test_expected VALUES ('{"report_date":"2026-06-15","report_id":"05000000-0000-4000-8000-000000000005","bureau":"transunion","creditor":"SYNTHETIC BANK","account_ref_last4":"1111","account_type":"revolving","ownership_status":"individual","opened_on":"2024-01-01","reported_on":"2026-06-01","ownership_source_page":2,"opened_source_page":2,"reported_source_page":2}');
GRANT SELECT ON metadata_test_expected TO authenticated;
SELECT set_config('request.jwt.claim.sub','05000000-0000-4000-8000-000000000002',true),set_config('request.jwt.claims','{"sub":"05000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE rejected boolean:=false;
BEGIN
 BEGIN PERFORM audit_metadata_fixture.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected)); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Client confirmation allowed'; END IF;
 IF EXISTS(SELECT 1 FROM audit_metadata_fixture.tradelines_with_metadata_review) THEN RAISE EXCEPTION 'Client can read staff-only accounts'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','05000000-0000-4000-8000-000000000007',true),set_config('request.jwt.claims','{"sub":"05000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE rejected boolean:=false;
BEGIN
 BEGIN PERFORM audit_metadata_fixture.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected)); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Read-only staff confirmation allowed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM audit_metadata_fixture.tradelines_with_metadata_review) THEN RAISE EXCEPTION 'Assigned read-only staff cannot view accounts'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','05000000-0000-4000-8000-000000000001',true),set_config('request.jwt.claims','{"sub":"05000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE rejected boolean:=false;
BEGIN
 UPDATE audit_metadata_fixture.credit_reports SET extraction_status='verified';
 UPDATE audit_metadata_fixture.tradelines SET needs_review=false;
 IF EXISTS(SELECT 1 FROM audit_metadata_fixture.tradeline_metadata_reviews) THEN RAISE EXCEPTION 'Ordinary flags improperly confirmed metadata'; END IF;
 BEGIN PERFORM audit_metadata_fixture.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload || '{"opened_on":"2025-01-01"}' FROM metadata_test_expected)); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Stale confirmation accepted'; END IF;
 PERFORM audit_metadata_fixture.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected));
 IF NOT EXISTS(SELECT 1 FROM audit_metadata_fixture.tradelines_with_metadata_review WHERE metadata_reviewed_by=auth.uid()) THEN RAISE EXCEPTION 'Staff confirmation not visible'; END IF;
 rejected:=false;
 BEGIN DELETE FROM audit_metadata_fixture.tradeline_metadata_reviews; EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Direct review deletion permitted'; END IF;
 UPDATE audit_metadata_fixture.tradelines SET balance=600;
 IF EXISTS(SELECT 1 FROM audit_metadata_fixture.tradeline_metadata_reviews) THEN RAISE EXCEPTION 'Account edit failed to invalidate review'; END IF;
 PERFORM audit_metadata_fixture.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected));
 UPDATE audit_metadata_fixture.credit_reports SET report_date=DATE '2026-06-16';
 IF EXISTS(SELECT 1 FROM audit_metadata_fixture.tradeline_metadata_reviews) THEN RAISE EXCEPTION 'Report date edit failed to invalidate review'; END IF;
END $$;
RESET ROLE;
