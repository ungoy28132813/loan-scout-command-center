# Dated community card research: 2026-12-08

Window: 2025-03-01 through 2026-12-08 inclusive. Prioritize 2026-08-01 onward. The accompanying CSV contains 22 reported applications, 17 approvals and 5 denials, from 20 distinct threads. Two threads each contribute two applications. Publication date is not necessarily the application date. N/A is missing, not zero. No customer credit reports, names, addresses, usernames or private identifiers are stored. These are self-reported/secondhand observations, not authenticated lender outcomes or representative samples.

Live database checkpoint: 216 source_review_candidates and zero application_outcomes before this batch; the user's earlier 215 count cannot be verified as labeled outcome records. Three exact catalog-card observations were inserted into source_review_candidates as secondary_source_pending_owner, representable=false. No new hard cutoffs. Do not import these into application_outcomes as client events.

## Observed counterexamples
- Discover it: 2026-10-24 report of $500 approval with a prior unpaid same-issuer charge-off from 2024; continuing account status not established. 2026-09-12 report of $6,000 approval after settled Discover debt and two older Chase charge-offs. Neither demonstrates universal tolerance.
- Elan: Fidelity 2025-10-21 $2,500 with 78% utilization and TU disclosure 653; 2026-10-03 $500 with EQ FICO8 647. Max Cash Preferred 2026-11-11 $500 despite mid-800s scores and $135k available credit. Do not transfer co-brand observations across products or infer a minimum existing limit.
- Chase: Southwest denial 2026-11-07 under self-reported 5/24; separate business Reserve denial on 2026-08-28 and approval reported 2026-10-29 after balance and exposure changes. Do not infer causal threshold from changes or count business cards as personal accounts without evidence.
- Citi Strata Elite high-score denial versus Double Cash approval are different products. No common score cutoff.
- Bilt Palladium high reported velocity and HELOC did not prevent this one approval; no numerical debt cutoff inferred.
- Capital One Venture X reported approval with low prior individual limit; do not equate network minimum new-card limit to prior-card eligibility requirement.

## Engine boundary and validation
1. Existing exact-product, current, independently supported hard rules remain authoritative for comparisons; unknown inputs remain unknown.
2. Community observations are research-only until independently supported and product matched. Do not promote anecdotes to lender-specific suppression, eligibility, odds or estimated starting limits.
3. Capture separate collection/charge-off status, age, paid status, amount, and same-issuer flag; preserve unknowns; do not infer from score factors.
4. Separate personal account openings from inquiries; separate owned revolving limits from authorized-user limits, total exposure from available credit, installment debt from monthly payments. No DTI calculation without verified income and required obligations.
5. Proposed recency analysis: stratify by product, score model, source quality and time window; keep 2025, early 2026, and Aug-Dec 2026 cohorts separate. Split training/evaluation chronologically and by applicant/thread to avoid leakage. Do not treat the observed approval fraction as population approval odds. No policy trend established with one 2025 observation and nonmatched profiles.
6. Before calibration, collect permissioned outcome evidence including application date, exact product, underwriting bureau/model, final decision and starting limit, and preapplication snapshot. Never use postapproval limits as preapproval input. Validate on held-out outcomes; report coverage, sample counts and uncertainty.
