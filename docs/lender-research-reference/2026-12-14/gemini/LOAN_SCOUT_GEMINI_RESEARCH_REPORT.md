# LOAN_SCOUT_GEMINI_RESEARCH_REPORT

**Research & Verification Pass:** Gemini Deep Research (incremental build on Claude baseline `loan_scout_claude_research.json`)
**Retrieval & Verification Date:** 2026-12-14
**Scope:** Exact 63 existing Loan Scout products (`#01`–`#63`) × 24 underwriting factors (`F01`–`F24`) = 1,512 cells. No products added, split, or renumbered. `My Apex Card` remains `UNMAPPED`.
**Deployment Status:** **PROPOSED IMPORT ONLY — NOT MERGED INTO LIVE DATABASE.** All candidate screening rules require human review before production activation.

---

## 1. Reconciled Coverage & Validation Metrics (1,512 Cells)

| Metric | Claude Baseline | Gemini Cumulative | Delta | Notes |
|---|---:|---:|---:|---|
| Total product-factor combinations | 1,512 | 1,512 | 0 | Exact 63 × 24 preserved |
| Structurally N/A cells | 18 | 18 | 0 | `#08` (16 cells) + `#15` (`F16`, `F24`) |
| Applicable cells | 1,494 | 1,494 | 0 | Denominator for coverage % |
| **Class A (All A-labelled cells)** | **39** (2.61%) | **42** (2.81%) | **+3** (+0.20 pp) | 37 mandatory + 5 procedural-only |
| — Class A mandatory-eligibility cells | 35 (2.34%) | 37 (2.48%) | +2 (+0.14 pp) | Added `#51 F21`, `#59 F18` |
| — **Strictly Gemini-revalidated verbatim mandatory A cells** | *0* | **20** (1.34%) | **+20** | 18 revalidated + 2 brand-new verbatim current primary |
| — Prosper `#50` prior-SEC corroborated (Sept 2, 2026 424B3 confirmed live; full body fetch pending) | — | 8 (0.54%) | — | `#50` (`F04, F15, F16, F18, F19, F20, F21, F22`) |
| — FNBO-Upstart `#31` carried from Claude (direct `fnbo.helpjuice.com` fetch pending) | — | 9 (0.60%) | — | `#31` (`F09, F11, F13, F15, F16, F17, F18, F19, F21`) |
| — Class A procedural-only cells (NEVER knockout) | 4 (0.27%) | 5 (0.33%) | +1 (+0.06 pp) | `#08 F14`, `#13 F14`, `#45 F14`, `#49 F14`, `#50 F14` |
| **Class B (Official qualitative / procedural)** | **99** | **118** | **+19** | 1 upgraded `B->A`; 20 moved `U/C/D/E->B` |
| — Statutory-only FCRA 605A cells (subset of B) | 60 | 60 | 0 | Cross-cutting federal law; reported separately |
| **Class C (Corroborated secondary)** | **24** | **23** | **-1** | 2 upgraded `C->B` (`#60 F19,F20`); 1 upgraded `D->C` (`#14 F07`) |
| **Class D (Observational)** | **7** | **4** | **-3** | 3 upgraded `D->B`; 1 `D->C`; 1 new `U->D` (`#46 F14`) |
| **Class E (Prior Loan Scout estimate only)** | **32** | **30** | **-2** | 2 upgraded `E->B` (`#30 F15`, `#58 F15`) |
| **Class U (Unknown)** | **1,293** | **1,277** | **-16** | 16 unknown cells resolved (`2->A, 13->B, 1->D`) |
| **Reconciliation (`N/A+A+B+C+D+E+U`)** | **1,512** | **1,512** | **0** | Verified programmatically |
| Broader coverage (Any A–E / 1,494) | 13.45% | 14.52% | +1.07 pp | `217 / 1,494` |
| **Substance coverage (A–D excl. statutory-only & E)** | **7.30%** | **8.50%** | **+1.20 pp** | `127 / 1,494` (up from `109 / 1,494`) |
| Factor-level status (Specific / Partial / Unresolved) | 14 / 5 / 5 | 14 / 6 / 4 | +1 partial | `F08` moved unresolved -> partial |

---

## 2. Independently Revalidated Mandatory Knockout Candidates (20 / 37 Verbatim)

All 20 cells below were verified verbatim on live primary lender/regulator sources on `2026-12-14` and have synthetic boundary unit tests in `loan_scout_gemini_candidate_tests.json`:

1. `#02 F15` (`GMR-0027` / `CLR-028`) — Amex BLOC: FICO >= 660 (version/bureau undisclosed; return `NEEDS_REVIEW` on VantageScore 3.0).
2. `#03 F12` (`GMR-0028` / `CLR-030`) — Amex Personal Loans: Active Amex Card + targeted offer (`2026-10-23` terms).
3. `#03 F17` (`GMR-0029` / `CLR-032`) — Amex Personal Loans: >= 60 days after signing last Amex PL + new preapproved offer (`2026-10-23` terms).
4. `#03 F18` (`GMR-0030` / `CLR-031`) — Amex Personal Loans: <= 2 active Amex Personal and/or Business Loans (`<= 1` to add another; BLOC inclusion undisclosed -> `NEEDS_REVIEW`).
5. `#08 F18` (`GMR-0040` / `CLR-038`) — AmeriCU Quick Cash: Limit of 1 Quick Cash loan per member (`2026-02-10` metadata).
6. `#12 F18` (`GMR-0031` / `CLR-107`) — Best Egg: <= 2 open loans, 1st in good standing, combined balances <= $100,000 (`2025-11-21`).
7. `#13 F15` (`GMR-0032` / `CLR-055`) — Chase BLOC: Personal FICO >= 660 (multi-owner: >= 1 guarantor >= 660; version/bureau undisclosed).
8. `#27 F22` (`GMR-0033` / `CLR-100`) — First Citizens SBA Express: No unremedied prior default causing loss to federal government (CAIVRS; Non-Controlling Minority Equity exception per SBA PN `5000-879464` eff. `2026-06-01`).
9. `#34 F15` (`GMR-0034` / `CLR-013`) — Happy Money: FICO >= 620 (`2026-12-07` page; version/bureau undisclosed).
10. `#41 F12` (`GMR-0035` / `CLR-132`) — KeyBank Preferred Credit Line: Online application requires existing KeyBank client (`2026-12-12`).
11. `#45 F18` (`GMR-0042` / `CLR-136`) — Navy Federal GO BIZ: 1 GO BIZ card per business membership, max 2 total.
12. `#46 F17` (`GMR-0036` / `CLR-070`) — Navy Federal GO REWARDS: Max 1 new NFCU credit card per 90 days.
13. `#46 F18` (`GMR-0037` / `CLR-071`) — Navy Federal GO REWARDS: Max 3 primary NFCU personal credit cards (Home Equity & GO BIZ excluded).
14. `#49 F18` (`GMR-0038` / `CLR-104`) — Prosper Direct: <= 2 loans outstanding, 1st current, held >= 6 months, combined principal <= $50,000.
15. `#49 F21` (`GMR-0044` / `CLR-106`) — Prosper Direct: Repeat borrower <= 15 days delinquent constraint on prior Prosper loans (12-mo lookback per `CLR-106`).
16. `#49 F22` (`GMR-0043` / `CLR-105`) — Prosper Direct: Repeat borrower 0 prior Prosper charge-offs.
17. `#51 F18` (`GMR-0002` / `CLR-023`, **expanded**) — SoFi Personal Loan: Existing SoFi PL borrowers >= 3 payments made on each existing SoFi PL (`AND` with `GMR-0001`).
18. `#51 F21` (`GMR-0001`, **NEW**) — SoFi Personal Loan: Existing SoFi PL borrowers 0 late payments in most recent 3 payments on each existing SoFi PL.
19. `#59 F18` (`GMR-0003`, **NEW**) — Wells Fargo BusinessLine: Applicant business must not already have a BusinessLine product (`= 0`).
20. `#60 F12` (`GMR-0039` / `CLR-087`) — Wells Fargo Personal Loan: Existing Wells Fargo customer with qualifying consumer product open >= 12 months.

---

## 3. Contradictions Audit (All 22 Items Addressed)

See `loan_scout_gemini_research.json -> contradictions` (`C-01` through `C-22`) for complete structured resolutions. Critical regulatory corrections:
* **C-16 (OCC Subprime Trigger):** Refuted by primary PDF `OCC Bulletin 2001-6a` (Jan 31, 2001) — FICO `<=660` and DTI `>=50%` are illustrative supervisory risk characteristics for exam/ALLL scoping, NOT federal denial mandates. Delete from rule candidates.
* **C-17 (10% Policy Exception Cap):** Refuted by `OCC Comptroller's Handbook - Sampling Methodologies` — 10% is an illustrative bank-set internal limit in statistical sampling examples, NOT a legal cap on manual overrides. Delete from rule candidates.
* **C-18 (40/60 Proxy Cutoff):** Refuted by `12 CFR § 1022.72(b)(1)` (Regulation V) — the 40/60 credit score proxy method governs Risk-Based Pricing Notices for *already-approved* consumers, NOT approval cutoffs. Delete from rule candidates.
* **C-01 / C-13 (Truist `#58` / LightStream):** Confirmed via CNBC Select (`2026-12-08`) that LightStream closed to new applications in October 2026 after Truist's sale to Carlyle Group. Truist branch Unsecured Personal Loans (`$3,500–$50,000`) remain active (`2026-12-09`).

---

## 4. Remaining Priority Gaps & Pass 5 Action Plan

* **Unresolved Priority Factors (`0` non-unknown cells across 62 applicable products):** `F01` (individual card utilization), `F03` (minimum primary tradeline credit limit), `F06` (minimum average account age), `F10` (lender-specific medical vs. nonmedical collection rules beyond voluntary bureau exclusions).
* **Pass 5 Exact Next Fetches (require direct HTTP download / authenticated portals rather than search snippets):**
  1. Direct EDGAR download of `https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm` (424B3, filed `2026-09-02`, 1.55 MB) to lock verbatim 2026 text for `#50` (`CLR-001`–`CLR-009`) and verify mortgage treatment in `#50 F20`.
  2. Direct HTTP fetch of `https://fnbo.helpjuice.com/minimum-credit-requirements` and `https://fnbo.helpjuice.com/eligible-upstart-loan` to independently validate `#31`'s 9 knockout candidates (`CLR-090`–`CLR-098`).
  3. Bulk parse of CFPB Credit Card Agreement Database quarterly ZIPs for all 22 catalog credit cards (`#01,#04,#05,#11,#14,#17,#18,#22,#23,#28,#29,#36,#37,#38,#45,#46,#53,#54,#55,#61,#62,#63`).
  4. Registration-gated KBRA / Morningstar DBRS / Fitch presale PDFs for Marlette Funding Trust 2025/2026 (`#12`) and SoFi SCLP 2026-C (`#51`) for *originator eligibility criteria* (distinct from pool averages).
  5. Direct SBA SOP 50 10 8.1 PDF (eff. `2026-10-01`) and Policy Notice `5000-879464` PDF for exact CAIVRS wording on `#27 F22`.
