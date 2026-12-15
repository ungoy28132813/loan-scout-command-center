# Loan Scout — ChatGPT Codex Ingestion & Integration Guide

Use this package (`loan_scout_gemini_codex_package.zip`) as the canonical, cumulative underwriting research snapshot as of **2026-12-14**. It builds directly on `loan_scout_claude_research.json` without losing any prior Claude findings, IDs, or estimates.

## 1. File Manifest

| Filename | Role | Row / Object Count |
|---|---|---|
| `loan_scout_gemini_research.json` | **Primary canonical cumulative JSON** (all 63 products, 24 factors, 115 sources, all Claude + Gemini findings, 60 supplemental rules, 15 lender leads, 22 resolved/audited contradictions, full 1,512-cell matrix, reconciled completion block) | 63 products / 1,512 matrix cells |
| `loan_scout_gemini_delta_findings.csv` | Incremental audit log of all Gemini findings & independent verbatim revalidations (29 Claude base columns + 7 audit columns) | 44 rows (`GMR-0001`–`GMR-0044`) |
| `loan_scout_gemini_coverage_matrix_long.csv` | Complete long-form 63 × 24 matrix with `source_ids` and `partial_subfield_notes` | 1,512 rows (0 duplicates) |
| `loan_scout_gemini_coverage_matrix_63x24.csv` | Complete wide-form 63 × 24 matrix matching Claude's exact 27-column schema | 63 rows × 27 cols |
| `loan_scout_gemini_candidate_tests.json` | Synthetic boundary & edge-case test suite for all 20 strictly revalidated mandatory Class-A rules | 20 test suites |
| `loan_scout_gemini_search_log.csv` | Reproducible search provenance and remaining access blockers | 29 search entries |
| `LOAN_SCOUT_GEMINI_RESEARCH_REPORT.md` | Human-readable executive summary, validation audit, contradiction dispositions, and Pass 5 roadmap | Narrative report |

## 2. Hard Invariants Codex Must Enforce

1. **Preserve IDs strictly:** Keep `#01`–`#63` and `F01`–`F24` unchanged. Do not add products, renumber IDs, add extra SBA products, or map `My Apex Card` (remains `UNMAPPED`).
2. **Dual-channel handling without renumbering:**
   - `#31` (FNBO Personal Loans): maintain explicit child channels (`FNBO-Upstart online` vs `FNBO branch`) under `#31`. Never apply `CLR-090`–`CLR-098` to branch applications.
   - `#58` (Truist Unsecured Personal Loans): mark `LightStream` channel `CLOSED (Oct 2026)` and route active product records to `Truist branch/phone ($3,500–$50,000)` pending owner confirmation.
3. **Knockout Promotion Gate (DO NOT auto-enable unverified rules):**
   - Only rows with `classification == "A"` **AND** `condition_type == "mandatory_eligibility"` **AND** `knockout_candidate == true` are eligible for hard-screening review.
   - **NEVER** trigger knockouts on the 5 Class-A procedural cells (`#08 F14`, `#13 F14`, `#45 F14`, `#49 F14`, `#50 F14`), on Class B/C/D/E guidance/estimates, or on statutory `F24` FCRA 605A cells.
   - Distinguish the **20 strictly Gemini-revalidated mandatory rules** (`source_verification_status == "verified_primary_verbatim"` in `loan_scout_gemini_delta_findings.csv`) from the 17 carried Claude mandatory candidates (`#50` = 8 pending direct Sept 2026 424B3 body fetch; `#31` = 9 pending direct `fnbo.helpjuice.com` fetch).
4. **Score-Model & Missing-Data Guard (`NEEDS_REVIEW`):**
   - Never equate `VantageScore 3.0` (e.g., SmartCredit / IdentityIQ) with any FICO score requirement (`#02 F15`, `#13 F15`, `#34 F15`, `#50 F15`). If required input or matching score model is absent, return `needs_review` — never fail or pass by assumption.
   - Output vocabulary for rule evaluation must be strictly: `published_requirement_met`, `published_requirement_not_met`, `needs_review`, or `not_applicable` (never approval probabilities or adverse-action decisions).
5. **Active-Loan Cap Polarity:**
   - Rules expressing maximum *total active* loans/cards (`<= 2` active on `#03 F18`, `#12 F18`, `#49 F18`; `<= 3` primary on `#46 F18`; `<= 1` on `#08 F18`, `#45 F18`, `#59 F18`) must evaluate `existing_active_count + 1 <= max_allowed` for a new-credit application.
6. **Compound Predicates (`predicate_group`):**
   - Link `GMR-0001` (`#51 F21`) and `GMR-0002` (`#51 F18`) via `AND` (`SOFI_REPEAT_AND_1`) for existing SoFi PL borrowers.
   - Delete or quarantine Master PDF legacy rules contradicted by `C-16` (OCC 2001-6a), `C-17` (OCC 10% sampling), `C-18` (12 CFR 1022.72 40/60 proxy), `C-07`/`C-08` (Happy Money), `C-09` (Prosper), `C-11` (Best Egg), `C-19` (Wells Fargo), `C-20` (SoFi), and `C-21` (AmeriCU NSF).

## 3. Recommended Post-Ingestion Unit Test Assertions

Run these assertions inside Codex immediately after importing `loan_scout_gemini_research.json` and the CSVs:
- `len(products) == 63` and `len(factors) == 24` and `len(matrix) == 1512`
- `18 N/A + 42 A + 118 B + 23 C + 4 D + 30 E + 1277 U == 1512`
- Zero duplicate `(product_id, factor_id)` keys in `loan_scout_gemini_coverage_matrix_long.csv`
- All 20 test suites in `loan_scout_gemini_candidate_tests.json` pass against the rule evaluator
- Every `source_id` referenced in `loan_scout_gemini_coverage_matrix_long.csv` exists in `loan_scout_gemini_research.json["sources"]`
