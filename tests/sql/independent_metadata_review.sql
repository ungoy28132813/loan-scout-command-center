-- Synthetic accounts and synthetic actors only; no existing roles modified. Entire transaction rolls back.
BEGIN;
INSERT INTO auth.users(id,email,aud,role) VALUES
 ('05000000-0000-4000-8000-000000000001','metadata-employee@example.invalid','authenticated','authenticated'),
 ('05000000-0000-4000-8000-000000000002','metadata-client@example.invalid','authenticated','authenticated');
INSERT INTO public.user_roles(user_id,role) VALUES
 ('05000000-0000-4000-8000-000000000001','employee'),
 ('05000000-0000-4000-8000-000000000002','client');
INSERT INTO public.clients(id,user_id,display_name,is_demo,created_by)
 VALUES('05000000-0000-4000-8000-000000000003','05000000-0000-4000-8000-000000000002','SYNTHETIC METADATA',true,'05000000-0000-4000-8000-000000000001');
INSERT INTO public.employee_permissions(user_id,can_edit_extractions)
 VALUES('05000000-0000-4000-8000-000000000001',true)
 ON CONFLICT(user_id) DO UPDATE SET can_edit_extractions=true;
INSERT INTO public.client_assignments(client_id,employee_id)
 VALUES('05000000-0000-4000-8000-000000000003','05000000-0000-4000-8000-000000000001');
INSERT INTO public.documents(id,client_id,category,storage_path,file_name,mime_type,size_bytes,uploaded_by)
 VALUES('05000000-0000-4000-8000-000000000004','05000000-0000-4000-8000-000000000003','credit_reports','05000000-0000-4000-8000-000000000003/synthetic.pdf','synthetic.pdf','application/pdf',100,'05000000-0000-4000-8000-000000000002');
INSERT INTO public.credit_reports(id,client_id,document_id,report_date,report_type)
 VALUES('05000000-0000-4000-8000-000000000005','05000000-0000-4000-8000-000000000003','05000000-0000-4000-8000-000000000004',DATE '2026-06-15','tri_merge');
INSERT INTO public.tradelines(id,report_id,client_id,bureau,creditor,account_ref_last4,account_type,is_open,balance,credit_limit,ownership_status,opened_on,reported_on,ownership_source_page,opened_source_page,reported_source_page,needs_review,extracted)
 VALUES('05000000-0000-4000-8000-000000000006','05000000-0000-4000-8000-000000000005','05000000-0000-4000-8000-000000000003','transunion','SYNTHETIC BANK','1111','revolving',true,500,1000,'individual',DATE '2024-01-01',DATE '2026-06-01',2,2,2,true,true);
CREATE TEMP TABLE metadata_test_expected(payload jsonb) ON COMMIT DROP;
INSERT INTO metadata_test_expected VALUES ('{"report_date":"2026-06-15","report_id":"05000000-0000-4000-8000-000000000005","bureau":"transunion","creditor":"SYNTHETIC BANK","account_ref_last4":"1111","account_type":"revolving","ownership_status":"individual","opened_on":"2024-01-01","reported_on":"2026-06-01","ownership_source_page":2,"opened_source_page":2,"reported_source_page":2}');
GRANT SELECT ON metadata_test_expected TO authenticated;
SELECT set_config('request.jwt.claim.sub','05000000-0000-4000-8000-000000000002',true),set_config('request.jwt.claims','{"sub":"05000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE rejected boolean:=false;
BEGIN
 BEGIN PERFORM public.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected)); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Client confirmation allowed'; END IF;
 IF EXISTS(SELECT 1 FROM public.tradelines_with_metadata_review WHERE id='05000000-0000-4000-8000-000000000006') THEN RAISE EXCEPTION 'Client can read staff-only accounts'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','05000000-0000-4000-8000-000000000001',true),set_config('request.jwt.claims','{"sub":"05000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE rejected boolean:=false;
BEGIN
 PERFORM public.accept_staff_extraction('05000000-0000-4000-8000-000000000005');
 IF EXISTS(SELECT 1 FROM public.tradeline_metadata_reviews WHERE id='05000000-0000-4000-8000-000000000006') THEN RAISE EXCEPTION 'Whole-report acceptance improperly confirmed metadata'; END IF;
 BEGIN PERFORM public.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload || '{"opened_on":"2025-01-01"}' FROM metadata_test_expected)); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Stale confirmation accepted'; END IF;
 PERFORM public.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected));
 IF NOT EXISTS(SELECT 1 FROM public.tradelines_with_metadata_review WHERE id='05000000-0000-4000-8000-000000000006' AND metadata_reviewed_by=auth.uid()) THEN RAISE EXCEPTION 'Staff confirmation not persisted'; END IF;
 rejected:=false;
 BEGIN DELETE FROM public.tradeline_metadata_reviews WHERE id='05000000-0000-4000-8000-000000000006'; EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Direct review deletion permitted'; END IF;
 UPDATE public.tradelines SET balance=600 WHERE id='05000000-0000-4000-8000-000000000006';
 IF EXISTS(SELECT 1 FROM public.tradeline_metadata_reviews WHERE id='05000000-0000-4000-8000-000000000006') THEN RAISE EXCEPTION 'Account edit failed to invalidate review'; END IF;
 PERFORM public.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000006',(SELECT payload FROM metadata_test_expected));
 UPDATE public.credit_reports SET report_date=DATE '2026-06-16' WHERE id='05000000-0000-4000-8000-000000000005';
 IF EXISTS(SELECT 1 FROM public.tradeline_metadata_reviews WHERE id='05000000-0000-4000-8000-000000000006') THEN RAISE EXCEPTION 'Report date edit failed to invalidate review'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
