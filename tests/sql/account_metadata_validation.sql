-- Synthetic rollback-only metadata validation. Requires migration 0049.
BEGIN;
DO $$
DECLARE base jsonb := '{"parserVersion":"synthetic-v9","provider":"smartcredit","reportType":"tri_merge","reportDate":"2026-06-15","pageCount":2,"hasTextLayer":true,"ocrUsed":false,"bureausDetected":["transunion"],"status":"partial","scores":[],"fields":[],"tradelines":[{"bureau":"transunion","creditor":"SYNTHETIC BANK","last4":"1111","accountType":"revolving","balance":100,"creditLimit":1000,"isOpen":true,"lateCount":0,"isCollection":false,"isChargeoff":false,"sourcePage":1,"needsReview":true}]}'::jsonb;
metadata jsonb := '{"ownership":"individual","openedOn":"2024-01-01","reportedOn":"2026-06-01","ownershipPage":2,"openedPage":2,"reportedPage":2}'::jsonb;
payload jsonb; bad jsonb; rejected boolean;
BEGIN
 PERFORM public.validate_client_extraction_payload(base);
 payload := jsonb_set(base,'{tradelines,0,metadata}',metadata,true);
 PERFORM public.validate_client_extraction_payload(payload);
 FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array(
   metadata || '{"ownership":"invented"}'::jsonb,
   metadata || '{"ownershipPage":3}'::jsonb,
   metadata || '{"ownershipPage":1.2}'::jsonb,
   metadata || '{"ownershipPage":null}'::jsonb,
   metadata || '{"openedOn":"2026-02-30"}'::jsonb,
   metadata || '{"openedOn":"2026-06-10"}'::jsonb,
   metadata || '{"reportedOn":"2026-07-01"}'::jsonb,
   metadata || '{"extra":"forbidden"}'::jsonb,
   metadata - 'openedOn',
   'null'::jsonb
 )) LOOP
  rejected := false;
  BEGIN
   PERFORM public.validate_client_extraction_payload(jsonb_set(base,'{tradelines,0,metadata}',bad,true));
  EXCEPTION WHEN OTHERS THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invalid supplemental metadata accepted'; END IF;
 END LOOP;
 rejected := false;
 BEGIN
  PERFORM public.validate_client_extraction_payload(jsonb_set(payload,'{ocrUsed}','true'::jsonb));
 EXCEPTION WHEN OTHERS THEN rejected := true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'OCR metadata accepted'; END IF;
END $$;
ROLLBACK;
