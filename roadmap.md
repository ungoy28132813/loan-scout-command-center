# Loan Scout build roadmap

## Targeted source-to-rule conversion (2026-11-30)
- [ ] Implement product-scoped verified SoFi repeat-loan, employment-alternative and business checking inputs through existing owner review and goal answers
- [ ] Validate database constraints and stage existing primary-source candidates idempotently; keep approvals pending and unresolved Prosper evidence unknown
- [ ] Fix ReportsPanel nullable identifiers, run synthetic regression/database rollback checks, verify preview, commit and conditionally publish

## SmartCredit personal-data and font fixes (2026-11-27)
- [x] Preserve visible word gaps in split names and normalize the embedded-font `ff` ligature
- [x] Split multi-line previous addresses at ZIP/ZIP+4 boundaries; capture current addresses and printed birth year locally
- [x] Add synthetic regressions and recheck the owner-supplied 28-page Classic report without logging personal values
- Verification: 206 application tests passed; the supplied report retained 27 account blocks, reconciled inquiries, corrected all inspected ligature artifacts, and made zero external extraction requests.

## Format-aware credit report accuracy (2026-11-26)
- [x] Unify staff/client PDF entry point; route text-based SmartCredit Classic/Ultra through coordinate reading with private, counts-only reading diagnostics
- [x] Read SmartCredit score grids and three-bureau summary cards using printed bureau order and bounded sections
- [x] Read exact inquiry windows and printed revolving-only utilization; retain Unknown for missing models/cells and conflicts
- [x] Verify parser/PDF workflows, preserve local-only reading and staff acceptance, document limits and commit
- Verification: 203 application tests passed; three owner-supplied Classic reports reconciled account/inquiry totals in Chromium with zero external requests; an Ultra sample retained a visible account-total review warning.

## In-app benchmark recovery (2026-11-20)
- [x] Add privacy-filtered log submission, owner-only AI Gateway diagnosis and persistent recovery outcomes
- [x] Add vetted recovery commands/downloads and reuse confirmed fixes without automatic financial-policy or code changes
- [x] Test real signed-in upload/diagnosis/recovery confirmation, privacy and cost controls; 175 tests and 15 read-only database checks passed

## Comprehensive AI benchmark (2026-11-20)
- [x] Improve timeout, missing-model and offline-failure recovery commands; PowerShell regression/self-tests and three real-command failure simulations passed
- [x] Add one-download local benchmark for installed models: exact-answer synthetic accuracy, source citations, injection resistance, latency/throughput, context, stability and bounded concurrency
- [x] Execute benchmark harness self-tests and accessible app/browser tests, document limits and commit
- [ ] Actual hardware/model benchmark awaits owner running the private-computer command; no remote machine access

## Local Ollama integration (2026-11-20)
- [x] Build owner-only public-source AI jobs and privacy-gated verified-outcome context; no report text or automatic policy changes
- [x] Build revocable outbound Windows worker connection, one-download setup, limits, offline handling and review controls
- [x] Run synthetic unit/database/browser checks, document Windows/hardware blockers and commit; do not publish
- [ ] Owner runs paired download on Windows; actual Ollama inference, answer accuracy and external preview connectivity await the owner computer

## Current accuracy and role QA (2026-11-20)
- [x] Test temporary client and employee browser workflows, including private task evidence and staff verification
- [x] Review auto-confirmed report facts for accuracy and fix reproducible defects with regression tests
- [x] Run unit/database/linter checks, remove synthetic fixtures, and record exact remaining gaps
- [x] Read completed deep security review; corrected automatic-trust and assignment-probe findings with tested migration 0042
- [ ] Fresh deep rescan after corrections — outside this checkpoint
- [ ] Full automatic-confirmation uncertainty/tampering review, abuse throttles and PDF memory stress — further implementation/QA required before go-live

## Platform / security
- [x] Role-based auth, invitations, active assignments, private documents, consent, audit logs, Security Center
- [x] Private owner bootstrap; no first-signup takeover; public registration off by default
- [x] Profile self-update safeguard and regression checks
- [x] Owner-only orphaned private-file inventory and safe cleanup
- [x] Optional email/password Create Account + magic links; no shared admin login
- [x] Section 01 security/identity/consent acceptance; passkey and remote sign-out blockers documented

## Phase 1
- [x] Client directory, documents, staff extraction and client staging
- [x] Browser-local PDF parser + synthetic fixtures; consented client structured submission and staff import/acceptance
- [x] Source-backed lender products and owner-only source review (4 explicitly approved scoped rules; 9 notes)
- [x] Deterministic matching, review center, immutable published snapshots, PDF export
- [x] Basic application pipeline, readiness tasks, one-way announcements

## Phase 2
- [x] Business funding profiles + goal-specific financial scoping (implemented before the build queue)
- [x] Historical credit-report comparison + utilization/paydown simulator (implemented before the build queue)
- [x] Section 02 browser-local OCR and expanded verified report analysis
- [x] Section 03 expanded official-source product catalog and on-demand research/review
- [x] Section 04 goal-scoped conditional answers, provenance, expanded deterministic rule coverage, joint safeguards
- [x] Section 05 goal-scoped funding planner, payment/affordability math, and safe cross-product scenarios
- [x] Section 05 approved draft-strategy workflow, utilization-rule preview, verification, and commit
- [x] Section 06 guided applications, sourced checklists, staff-only outcome evidence, and real-record monthly metrics
- [x] Section 06 rollback/browser acceptance, cleanup, queue documentation, and commit
- [x] Section 07 client publishing, prioritized task evidence, private documents, and downloadable PDF export
- [x] Section 07 rollback/browser/download acceptance, cleanup, queue documentation, and commit
- [ ] Observed outcomes / learning (Phase 3; owner review required)
- [ ] On-demand lender policy research (Phase 3; no scheduled monitoring)

## Build queue acceptance
- [x] Sections 01–06 completed with documented acceptance and rollback/security checks
- [x] Section 07 complete and committed; client/employee evidence flow and WebKit download additionally verified
- [ ] Section 08 partial — AI interpretation/source ZIP blocked; observations/history foundation verified
- [ ] Section 09 partial — additional uncertainty/security/accessibility/legal readiness work remains
- [x] Approve clear lender source items (4 Prosper rules); others kept as notes
- [x] Automatic receipt/import with staff-only trusted verification (security correction to unsafe auto-confirmation)

## Final deep-review correction (2026-11-20)
- Completed deep review reported one staff-assignment probe warning and three automatic-verification errors. Migration 0042 restricts caller-selected relationship checks and disables automatic promotion to verified evidence. Automatic receipt/import is retained, but staff acceptance is now required for trusted matching; this safety correction supersedes earlier automatic-confirmation statements above. Owner-requested automation cannot establish independent accuracy of client-supplied readings.
- Final real synthetic browser check passed: imported submission has no staff reviewer; client verification attempt and another-user assignment probe denied; loadFacts has no scores before staff review and exact Experian FICO 8=702 after authorized owner acceptance. Final synthetic file/client removed; no policies approved or public deployment.
- Deep findings were addressed and tested locally; a fresh deep rescan is still required before claiming clearance. Sections 08/09 remain partial; passkeys, remote token invalidation, AI interpretation, abuse throttles, large-PDF stress, full accessibility and legal go-live approval remain open.
