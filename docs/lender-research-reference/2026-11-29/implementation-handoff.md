# Implementation handoff — lender intelligence, matching and funding

Reference only. This is a proposed implementation plan, not a schema migration, runtime feature, completed task, or source approval. Do not bulk import the archive. Do not activate rules without explicit owner approval. Preserve current matching behavior and public repo data boundaries.

## Priority platform research

| Platform | Reported in-window material | Feature concepts (not vendor-specific policy) | Source locator |
|---|---|---|---|
| Provenir | September 2026 vendor assessment | Rule simulation, data orchestration, model governance, manual review | https://www.provenir.com/platform/decisioning/ |
| FICO Decision Modeler / Blaze Advisor | FY2026 SEC report | Configurable rules, versioning, challenger strategy comparison | https://community.fico.com/s/decision-modeler-overview |
| Happy Money Hive | March 2 and October 20, 2026 announcements | Personal-loan origination, decisioning, partner-specific underwriting | Recover exact official announcements |
| Prosper | September and November 2026 SEC disclosures | Product/channel scope, exposure, rule evidence and outcome validation | https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm |
| MeridianLink | November 3, 2026 product enhancements | Consumer lending workflows and manual review | https://www.meridianlink.com/products/consumer-lending-software/ |
| nCino | March 2026 SEC annual report | Commercial and consumer LOS, financial analysis, workflow | https://www.ncino.com/solutions/commercial-lending |
| Experian | September 2026 Activate announcement | Cash flow and offer matching; separate from PowerCurve | https://www.experian.com/business/solutions/credit-decisioning |
| Lendflow | November 2026 ML guide | Configurable policies, business data and testing | https://www.lendflow.com/solutions/credit-underwriting-and-decisioning |

General product documentation describes capabilities, not particular customer implementations. Exact dates and source locators must be rechecked.

## Proposed acceptance gates

1. **Lender intelligence and analytics:** on-demand only, public source retrieval and identity resolution; keep legal institution, brand, issuer, partner, product, channel and relationship type separate. Maintain source URL, title, exact locator, publication/effective/retrieval dates, status, review provenance and scope. Distinguish named decision system, general risk models, LOS, servicing, data provider, monitoring, vendor customer listing, announced rollout and deployed technology. Preserve unknowns. Compare current and superseded policies; route conflicts for manual review. No background monitoring under current project decisions.
2. **Underwriting and matching:** re-open a dated primary source within the owner's approved window (2025-07-01 through 2026-11-29 for this supplemental archive). Verify exact wording, applicability, date and model/bureau where relevant, distinguish hard thresholds from typical guidance and contractual terms. Stage only representable candidates through existing source review. Nonrepresentable findings remain notes. Owner reviews and approves separately. Keep rule versions, reason codes, exceptions, historical decision replay and independently labeled synthetic benchmark cases. No scoring-model substitution, unverified cutoff, simulated approval or estimated policy failure.
3. **Funding strategy and simulations:** verify exact product amount, fee, term and repayment structure; separate marketed ceilings, actual hypothetical requests, net proceeds, revolving limits, cash flow, debt obligations and fee-adjusted scenarios. Never assume a product's fixed-fee/weekly repayment is standard APR amortization. Apply documented revenue-dependent restrictions only after precise source and scope verification; unknown inputs remain unknown. Independently test arithmetic and stress scenarios.
4. **Model governance:** borrow design principles from OCC/FDIC and vendor publications; do not imply regulated lender certification. Validate source extraction, rule interpretation, product isolation, policy conflict handling and historical replay independently. Use only synthetic or explicitly authorized private local cases. Real local model performance needs actual held-out testing. No proprietary model reconstruction from applicant data or attempts to evade confidential access restrictions.
5. **Measurement:** 80% readiness is a development target, not approval odds or measured accuracy. Report distinct denominators for lender-level technology relationships, product-level underwriting evidence, current owner-approved rules, sourced repayment fields, verified observations and independent benchmark correctness. The prior reported 95.83% technology coverage cannot increase active-rule coverage by itself.

## First work items

- Reconcile source-review candidates and existing Prosper rules before proposing anything new.
- Verify Amex offer-specific exposure and SoFi personal/business channels from exact documents.
- Recover missing primary URLs and dates for the 24-lender technology roster; do not convert reported status into verified status by copying JSON.
- Investigate Dollar Bank current product-specific ARGO/Numerated deployment and Apex program-specific issuer/decisioning. Treat historical and vendor-level evidence separately.
- Prepare a reviewed research evidence model for eventual integration; use Lovable-managed process for any required schema changes, not direct edits to migration directories.
- Add synthetic tests for date windows, missing citations, exact scope, conflict handling and fee/repayment structure before any runtime change.

No client data, credentials, raw reports, lender policies or production deployment belong in this archive.
