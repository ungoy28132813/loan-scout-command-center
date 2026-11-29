-- Synthetic rollback-only account-count and page validation, after applying 0051.
BEGIN;
DO $$
DECLARE base jsonb := '{"parserVersion":"synthetic-v10","provider":"smartcredit","reportType":"tri_merge","reportDate":"2026-06-15","pageCount":2,"hasTextLayer":true,"ocrUsed":false,"bureausDetected":["transunion"],"status":"partial","scores":[],"fields":[{"bureau":"transunion","key":"total_tradelines","value":2,"sourcePage":2,"confidence":"high","needsReview":true}],"tradelines":[]}'::jsonb;
bad jsonb; rejected boolean;
BEGIN
 PERFORM public.validate_client_extraction_payload(base);
 FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array(
   jsonb_set(base,'{fields,0,value}','2.5'::jsonb),
   jsonb_set(base,'{fields,0,value}','-1'::jsonb),
   jsonb_set(base,'{fields,0,sourcePage}','1.5'::jsonb),
   jsonb_set(base,'{fields,0,sourcePage}','3'::jsonb),
   jsonb_set(base,'{fields,0,key}','"unsupported_demo"'::jsonb)
 )) LOOP
  rejected:=false;
  BEGIN PERFORM public.validate_client_extraction_payload(bad); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invalid population evidence accepted'; END IF;
 END LOOP;
END $$;
ROLLBACK;
