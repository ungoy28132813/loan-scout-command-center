# SmartCredit PDF extraction verification (Priority 1)

Scope: original SmartCredit Classic 3B and Ultra 4K 3B PDFs, with a readable text layer. IdentityIQ and native SmartCredit HTML validation are excluded by owner direction. Existing other-format paths are untouched. No remote AI, no changes to lender matching, no database migrations.

## Local evidence and retries

The coordinate parser captures original PDF page, x position, text baseline y and width for each recognized source span. These are not invented glyph bounding boxes. Multi-line and repeated readings retain their original spans. The owner-only audit keeps the full source index in browser memory for the selected read. Existing staff score/summary source refs include the first span; existing tradeline persistence still stores its original account page. Full persisted per-field tradeline geometry is not part of this schema-free change. Report conflicts remain review-required.

When printed date, score, balance, account, payment or inquiry checks fail, the text-layer path performs at most one alternate geometry grouping (2.5 points vs 3.8). It compares the original and alternate readings without choosing the more favorable values. A conflict marks every mapped fact for review. Agreement never cures failed checks. Payment-grid render failures receive one fresh-buffer retry; repeated failure clears all classifications. A successful retry still blocks quick acceptance.

## Independent golden benchmark

Open the owner dashboard and use **SmartCredit PDF accuracy audit (local only)**. Select the original PDF and its independently prepared JSON labels. No label generation from parser output: a human must transcribe from the source document without seeing parser output, including omitted source fields and unexpected account blocks. Use a second reviewer on a representative sample. Keep both files outside this public repository, including in Git history, GitHub Actions, issues and logs.

Compute the exact PDF SHA-256 locally, for example in Windows PowerShell:

    (Get-FileHash -Algorithm SHA256 -LiteralPath 'C:\private\report.pdf').Hash.ToLower()

Prepare a private JSON file in this schema (example values only; not a complete report):

    {
      "schemaVersion": 1,
      "pdfSha256": "<64 lowercase hex characters>",
      "independentlyLabeled": true,
      "readings": {
        "scoreModel": "VantageScore 3.0",
        "scores/transunion": 701,
        "reportDate/transunion": "2026-06-15",
        "summary/transunion/Open Accounts": "1",
        "accounts/1/section": "Revolving",
        "accounts/1/creditor": "SYNTHETIC BANK",
        "accounts/1/transunion/Account Number": "1111",
        "accounts/1/transunion/Balance Owed": "$100",
        "accounts/1/transunion/Days Late/d30": 0,
        "accounts/1/transunion/payment/2026-01/1": "OK",
        "inquiries/1/bureau": "transunion",
        "inquiries/1/date": "2026-01-01",
        "inquiries/1/creditor": "SYNTHETIC BANK",
        "result/reportDate": "2026-06-15",
        "result/reportType": "tri_merge"
      }
    }

Keys: use printed account-block order (1-based), printed inquiry order, exact canonical row labels in coordinates.ts, bureau slugs transunion/experian/equifax, month ISO YYYY-MM and occurrence number (usually 1). Raw printed values are strings except scores, late counts and normalized dates; explicit unknowns are null. Account Number is last four visible digits only. Include all recognized printed summary/account fields, all three bureau cells including unknowns, late count slots, all individual payment cells, and every dated inquiry. For match-facing facts, include all result/scores/N/{bureau,value,model,scoreDate}, result/fields/N/{bureau,key,value}, result/accounts/N/{bureau,creditor,last4,accountType,balance,creditLimit,isOpen,lateCount,isCollection,isChargeoff,ownership,openedOn,reportedOn}, result/reportDate and result/reportType in the documented output order (see golden-audit.ts). Label source omissions even if the parser does not emit them. Do not include SSNs, full account numbers, addresses, name, date of birth or employers. Identity fields, detailed public record sections not yet extracted, full account number and non-underwriting pages are outside this benchmark's measured scope.

The panel rejects a PDF hash mismatch, truncated/OCR/non-coordinate reads, and invalid label format. Repeated runs of the same PDF replace rather than inflate the sample. No raw values, file names, labels, hash or report content are exported or saved. Only session counts, timing and source-span counts are shown.

Known accuracy = correct known values / (correct known values + mismatches + missing + unexpected). Correctly matching unknowns are reported separately and never increase accuracy. A corpus target requires at least two distinct PDFs, at least 1,000 scored checks, zero missing and unexpected entries, and measured accuracy >= 99.9%. These are operational minimums, not a statistical guarantee. The application cannot establish whether a human genuinely labeled every source field; independent review is mandatory. Report performance and correctness separately. Do not call the gate satisfied without real independent labels and recorded counts; synthetic tests are not a real-report benchmark.

## Status

- Prior verified boundary fixes: PR #9, 251 passing tests.
- Native SmartCredit HTML and IdentityIQ validation removed from Priority 1 scope.
- Real-report full-field accuracy: unverified until independently labeled PDFs are available.
- This is a narrower underwriting-field accuracy benchmark, not a claim that every item in a consumer credit disclosure is extracted.

## Supplemental account metadata (v9)

The SmartCredit coordinate adapter preserves explicit individual, joint, authorized-user and terminated ownership labels, plus exact printed opening and reporting dates and separate source-page references. Unknown values remain null. A missing or conflicting source location prevents persistence of that reading. Dates must be valid, no later than the reconciled snapshot, and chronologically consistent. Supplemental values are not independently verified by ordinary report acceptance and are not used as matching facts. Existing reports are not backfilled. The private golden label set now includes result/accounts/N/{ownership,openedOn,reportedOn}; re-label independently from the PDF, never from parser output.

## Printed population count (v10)

Preserve the printed Total Accounts summary as `total_tradelines` only if an original PDF source location exists. Add its exact page to the audit evidence mapping. The owner/staff metadata panel compares verified, source-backed printed total and open counts with the independently reviewed observed account set; ambiguous or duplicate fields and absent sources block count reconciliation. Equal counts do not prove that every identity and field matches the original PDF, so populationComplete remains false and derived characteristics never feed eligibility automatically. Older reports require independently entered source-backed counts or fresh extraction; no silent backfill. Client validation accepts the new count and rejects fractional source-page numbers. Golden label files must be independently updated for the new output.

## Standalone local verification build

The same production extraction code now lives in `src/lib/credit-report-parser/extract.ts`, with database persistence remaining in `save.ts`. The owner audit and standalone page both call that exact module in text-only audit mode. The standalone build refuses non-loopback hosts, uses a local-only Content Security Policy, and has no authentication/database dependency. Build with `bunx vite build --config vite.offline-audit.config.ts`; CI packages the static build after a synthetic Chrome smoke test that compares ten independently specified source readings. Extract the `offline-smartcredit-audit` artifact, serve it with Python on loopback as described in its README, and select private PDFs and independent labels only from a local folder outside the repository. No source documents or labels are included in CI. Counts-only export excludes filenames, hashes, raw readings and source-location keys. Synthetic smoke does not replace the actual private full-field benchmark.
