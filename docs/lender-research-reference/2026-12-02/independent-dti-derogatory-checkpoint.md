# Independent DTI, collections and charge-off evidence checkpoint
Date: 2026-12-02. Project: Brightpath Loan Scout. Classification: public-source metadata only.

## Owner's requested rule standard
A lender's exact-product, exact-channel published requirement may be reviewed and activated independently. Do not require a full lender underwriting profile before considering one documented DTI, collections or charge-off maximum. Missing *other* policy fields are unknown and must not silently fail or become assumed zero. For any one enforceable rule, retain its actual numerical ceiling, product/channel scope, current source URL and the report/evidence definition the engine can evaluate. An undated qualitative statement such as "DTI is considered" establishes an underwriting factor, not a numerical cutoff.

## 2026-12-02 live baseline
- 24 lenders; 63 products; 28 active rules across 8 distinct lenders.
- 79 pending source-review records; all 79 were marked representable=false, with no pending executable rule.
- Exactly one active minimum score key and one active max_dti_pct key. No active max_collections or max_chargeoffs keys.
- Prosper Note Channel individual borrower's max DTI is 50% and is **already active**; never duplicate.
- Prosper returning-borrower charge-off rule is **already active** as the composite product-specific historical condition. It is not a max number of charge-offs on a generic tri-merge report.

## Fresh primary-source observations, checked with TinyFish
- Prosper Note Channel / dated September 2026 SEC prospectus: up to 50% DTI, product- and channel-specific. https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm . Existing rule remains active.
- Prosper help: repeat borrowers must have no prior charge-offs on Prosper-originated marketplace borrower loans; do not conflate with all credit-report charge-offs. https://help.prosper.com/hc/en-us/articles/210013963-What-are-the-minimum-criteria-to-borrow-on-Prosper
- Truist unsecured personal loan: lender states DTI and FICO are reviewed, but does not publish an exact numerical DTI maximum on this page. https://www.truist.com/loans
- Navy Federal GO REWARDS card: monthly DTI is considered when applying; no numeric maximum published on the referenced page. This is a card, not a personal-loan rule. https://www.navyfederal.org/loans-cards/credit-cards/go-rewards.html
- Happy Money Payoff Loan: publishes a 620 FICO minimum and describes DTI as "lower is better"; does not publish a numerical DTI cutoff here. "Current delinquencies ideally zero" is not a universal collections or charge-off limit. https://happymoney.com/getting-approved

No additional pending source supplied a separate precise, supported numerical DTI, collections or charge-off maximum. Therefore there is no evidence-supported new active credit-factor rule to count from these pending records; no assumed-zero thresholds or bulk retroactive approvals.

## Live migration reconciliation
- Repository journal: 56 entries; production drizzle.__drizzle_migrations: 48, ending at 0047.
- Existing read-only structural script run again against live database: 59 of 60 structural/seed checks passed. The only discrepancy was Prosper historical candidate effective_date compared to the source's 2026-09-02 version date.
- The source archive documents that current structures/functions from 0048-0055 are largely present and validated despite missing journal entries. **Never replay already-applied schema changes or backfill managed journal rows by direct SQL**. Managed reconciliation of object definitions, permissions, histories and backfills is still required.
- Lovable's managed agent was asked to execute this scope and inspect history; the turn terminated out_of_credits before a migration or code change. No journal rows were added.

## GitHub enhancement in this branch
The source-review preflight now explicitly accepts a single complete DTI, collections or charge-off criterion without requiring any other family of criteria. For the individual criterion alone it verifies a meaningful numeric limit (DTI 0-100%, nonnegative integer collection/charge-off count) and requires a known report bureau for bureau-count rules. It retains existing source freshness, product scope, owner role and approval controls. Synthetic tests cover sparse valid rules and unspecified thresholds. This is an acceptance check, **not** automatic database activation or automatic owner impersonation.

## Next operational gates
1. Run CI on this source change and synchronize the reviewed commit to Lovable through GitHub two-way sync.
2. Complete the managed 0048-0055 journal reconciliation through Lovable's supported migration mechanism, not a manual insertion.
3. When a fresh official exact-product source supplies a numeric DTI, collections, or charge-off policy, stage only that criterion, with evidence and precise measurement scope. It can then pass owner-authenticated review independently of other lender research.
4. Recount active rules, 24-lender coverage and pending source records by live database readback after any authenticated rule activation.

No applicant data, client credentials, fake source dates, or fabricated underwriting cutoffs were imported.
