export interface PreparationNote {
  seed: string;
  product: string;
  source: string;
  version: string | null;
  exactCriterion?: string;
  phase: "Application" | "Funding" | "Program review" | "Request planning" | "Account servicing";
  action: string;
  limitation: string;
}

export const PREPARATION_NOTES: readonly PreparationNote[] = [
  {
    seed: "wf_relationship",
    product: "bb9e3830-ecf1-4bd8-924d-28ddafecaefe",
    source: "https://www.wellsfargo.com/personal-loans/checklist/",
    version: null,
    exactCriterion:
      "Must be an existing Wells Fargo customer with a qualifying consumer product (e.g. account) open at least 12 months",
    phase: "Application",
    action:
      "Confirm with Wells Fargo that the applicant has a qualifying consumer product open for at least 12 months.",
    limitation:
      "Official checklist confirmed December 8, 2026; policy publication date is unknown. Relationship confirmation only, not a credit score cutoff or approval.",
  },
  {
    seed: "bestegg-2025-11-repeat-loan-combined-balance",
    version: "2025-11-21",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan",
    phase: "Request planning",
    action:
      "Ask Best Egg to confirm which balances count toward the $100,000 combined-balance limit and whether the requested loan is included. Use current lender records, not report balances alone.",
    limitation:
      "The timing and precise balance definition are unresolved. Do not infer a maximum new loan.",
  },
  {
    seed: "amex_personal_20261023_repeat",
    version: "Last modified 2026-10-23; effective date not stated",
    product: "29086b08-f3dc-48b9-ba73-d2cf28a8dc9b",
    source: "https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/",
    phase: "Application",
    action:
      "Verify whether a prior personal loan was accepted, the most recent agreement signing date, and a new pre-approved offer. Use completed days, not rounded months.",
    limitation: "The repeat-borrowing condition does not establish continuing eligibility.",
  },
  {
    seed: "dcu-2026-01-membership-opening",
    version: "2026-01-22",
    product: "cd46ee8c-b403-4ce6-a974-99279b5a385d",
    source:
      "https://www.dcu.org/financial-education-center/budgeting-saving/how-to-budget-for-unexpected-expenses.html",
    phase: "Funding",
    action:
      "Confirm DCU membership is established before opening the loan; if absent, review membership options with DCU.",
    limitation:
      "This is an account-opening prerequisite, not a minimum membership age or an application rejection rule.",
  },
  {
    seed: "nihfcu-personal-loan-membership-disbursement",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "bb5508c1-ff0f-4edb-ab7c-2d19b9da03d3",
    source: "https://www.nihfcu.org/apply-for-loan/",
    phase: "Funding",
    action:
      "Confirm membership requirements with NIH FCU and establish any required membership before disbursement.",
    limitation:
      "The application page explicitly permits nonmembers to apply; membership is required at disbursement. The policy publication date is unknown.",
  },
  {
    seed: "nihfcu-personal-line-membership-disbursement",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "859e7ec7-b257-4b95-aec2-826d81461e52",
    source: "https://www.nihfcu.org/apply-for-loan/",
    phase: "Funding",
    action: "Confirm NIH FCU membership requirements for opening this specific line of credit.",
    limitation:
      "The application notice explicitly lists the personal line of credit. Confirm disbursement details; the policy publication date is unknown.",
  },
  {
    seed: "firstcitizens-2026-10-sba-program-eligibility",
    version: "2026-10-01",
    product: "e88ff23b-ab75-4130-ad9c-36a87b327f42",
    source: "https://legacy.sba.gov/document/sop-50-10-lender-development-company-loan-programs",
    phase: "Program review",
    action:
      "Have a qualified SBA lender review program scope, business size, permissible activity, location, credit-elsewhere requirement and applicable exceptions under the current SOP.",
    limitation:
      "SBA program screening is separate from First Citizens' underwriting. Do not infer a universal one-year operating requirement from typical guidance.",
  },
  {
    seed: "truist-simple-official-revenue-cap",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "3ab83a50-ba1e-4f56-8cec-18bc12c129ba",
    source: "https://www.truist.com/small-business/loans/simple-business-loan",
    phase: "Request planning",
    action:
      "Confirm unsecured channel, monthly gross revenue, operating age and nonprofit status. Compare the request with the conditional revenue cap; requests above $50,000 require additional asset verification.",
    limitation:
      "Undated disclosure; illustration only. A calculated cap is not an approved amount.",
  },
  {
    seed: "nfcu-gobiz-faq-membership-limit",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://employeeinfo.navyfederal.org/content/nfo/en/home/services/business/faqs.html",
    phase: "Request planning",
    action:
      "Ask Navy Federal whether any membership-age limit applies. An older FAQ copy described a possible $5,000 cap for memberships under one year; the current public FAQ does not state that cap.",
    limitation:
      "Older undated guidance, not confirmed in the current public FAQ. Never use it as a current limit, denial, promised amount or minimum membership age.",
  },
  {
    seed: "prosper-2026-marketplace-us-bank-account",
    version: "2026-09-02",
    product: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    source:
      "https://www.sec.gov/Archives/edgar/data/1542574/000141626526000038/prospectus-september2026.htm",
    phase: "Application",
    action:
      "Confirm a U.S. bank account is available for borrower registration and that the designated deposit account can be verified before funding.",
    limitation:
      "Marketplace registration and funding only; do not transfer Note Channel score thresholds or collect account numbers.",
  },
  {
    seed: "prosper-2026-note-us-bank-account",
    version: "2026-09-02",
    product: "bcae0d72-ae30-4bec-8f61-b00d88055915",
    source:
      "https://www.sec.gov/Archives/edgar/data/1542574/000141626526000038/prospectus-september2026.htm",
    phase: "Funding",
    action:
      "Confirm the borrower has a U.S. bank account and can establish ownership of the designated deposit account before funding.",
    limitation:
      "Separate from Note Channel credit conditions; no account or routing number is collected.",
  },
  {
    seed: "prosper-2026-marketplace-restricted-proceeds",
    version: "2026-09-02",
    product: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    source:
      "https://www.sec.gov/Archives/edgar/data/1542574/000141626526000038/prospectus-september2026.htm",
    phase: "Application",
    action:
      "Review intended use against Prosper's published restrictions on securities, postsecondary education, illegal activity and gambling.",
    limitation: "Purpose review only; no eligibility or approval result is calculated.",
  },
  {
    seed: "huntington-2026-voice-application",
    version: "2026-11",
    product: "d60d6a80-23a2-453f-b42d-14d5ba30df48",
    source: "https://www.huntington.com/-/media/pdf/VoiceBusinessCreditCardESS.pdf?la=en",
    phase: "Application",
    action:
      "Have the business owner or authorized officer confirm authority to apply and prepare any financial statements Huntington requests.",
    limitation:
      "November 2026 disclosure; credit report authorization is not a specified bureau, pull type or minimum score.",
  },
  {
    seed: "happymoney-active-delinquency-reference-20261130",
    version: "Undated policy; checked 2026-11-30",
    product: "e74ec2bc-8d71-43da-997b-9a848c615c38",
    source: "https://happymoney.com/getting-approved",
    phase: "Application",
    action:
      "Review any current delinquencies for accuracy and discuss the lender's recommendation to resolve them before applying.",
    limitation: "Zero is described as ideal, not a hard cutoff. The publication date is unknown.",
  },
  {
    seed: "keybank-personal-states",
    version: "Policy date not established; checked 2026-11-30",
    product: "952a4995-75ef-433c-ae4d-99e8e29cd367",
    source: "https://www.key.com/personal/loans-lines/unsecured-personal-loan.html",
    phase: "Application",
    action:
      "Confirm that the current personal-loan offer is available in the applicant's state directly with KeyBank.",
    limitation:
      "The retained state list is undated; do not infer availability or denial from a location alone.",
  },
  {
    seed: "keybank-preferred-line-official-residency",
    version: "Official page checked 2026-11-30; publication/effective date unknown",
    product: "0512d19e-e6bd-4157-9c09-0a8bce9927b1",
    source: "https://www.key.com/personal/loans-lines/personal-line-of-credit.html",
    phase: "Application",
    action:
      "Confirm current state availability and whether the chosen application route requires an existing KeyBank relationship.",
    limitation:
      "The eligibility policy date is unknown; an online-channel prerequisite is not a universal branch requirement.",
  },
  {
    seed: "chase-bloc-primary-revenue-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/support/banking/bloc-faqs",
    phase: "Application",
    action:
      "Prepare the last fiscal year's business revenue and ask Chase which standard or relationship-managed criteria apply.",
    limitation:
      "The $100,000 figure is standard-channel guidance with exceptions; the policy date is unknown.",
  },
  {
    seed: "chase-term-primary-revenue-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "4bb750ae-5a90-49f4-9d16-0b666b263a1e",
    source: "https://www.chase.com/business/banking/loans",
    phase: "Application",
    action:
      "Prepare business revenue records and confirm the exact term-loan program with a Chase banker.",
    limitation:
      "The $100,000 standard figure does not establish a universal exclusion; the policy date is unknown.",
  },
  {
    seed: "nfcu-gobiz-membership-card-count-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://www.navyfederal.org/services/business/faqs.html",
    phase: "Application",
    action:
      "Confirm existing GO BIZ cards per business membership and the total count with Navy Federal before requesting another card.",
    limitation:
      "The FAQ describes one card per business membership and two total; exact count scope and publication date remain unknown.",
  },
  {
    seed: "americu-quickcash-single-loan",
    version: "Policy date not established; checked 2026-11-30",
    product: "daf0645a-23c0-40eb-98dd-27ca3be363ae",
    source: "https://www.americu.org/current-rates/",
    phase: "Application",
    action:
      "Confirm whether an existing Quick Cash loan is outstanding and review automatic payments with AmeriCU.",
    limitation:
      "The one-loan condition is published; its own policy date is not established by nearby pricing dates.",
  },
  {
    seed: "amex-bloc-recent-revenue",
    version: "Policy date not established; checked 2026-11-30",
    product: "216c1d91-903e-4d57-8319-73347a56a9b4",
    source: "https://www.americanexpress.com/en-us/business/business-line-of-credit/",
    phase: "Application",
    action:
      "Prepare verified recent monthly business revenue and confirm the averaging period with American Express.",
    limitation:
      "The published $3,000 monthly minimum is not an annual revenue or deposit threshold; the policy date and averaging period remain unknown.",
  },
  {
    seed: "bestegg-2026-02-prequal-stage",
    version: "2026-02-19",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source: "https://www.bestegg.com/blog/prequalify-personal-loan/",
    phase: "Application",
    action:
      "Review the soft-inquiry prequalification option first. Confirm the inquiry and verification requirements before proceeding to a formal application.",
    limitation:
      "February 19, 2026 guidance; prequalification is not approval and does not guarantee final terms.",
  },
  {
    seed: "bestegg-2025-11-state-amount-minima",
    version: "2025-11-18",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/115002658831-How-much-can-I-borrow-Personal-Loans",
    phase: "Request planning",
    action:
      "Confirm the current state-specific requested amount minimum. The November 18, 2025 guidance lists amounts greater than $6,500 in MA, $5,000 in OH and $3,000 in GA.",
    limitation:
      "Requested principal guidance only; confirm current terms rather than treating the dated list as a denial rule.",
  },
  {
    seed: "bestegg-2025-12-application-location-conflict",
    version: "2025-12-04",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/360020629712-What-are-the-requirements-to-apply-for-a-loan",
    phase: "Application",
    action:
      "Confirm residence-based product availability directly with Best Egg before submitting an application, especially in Nebraska.",
    limitation:
      "The December 4, 2025 help article and current product page differ on Nebraska; neither list establishes a resolved current rule.",
  },
  {
    seed: "firstcitizens-2026-10-sba-express-typical-operation",
    version: "2026-10-26",
    product: "e88ff23b-ab75-4130-ad9c-36a87b327f42",
    source:
      "https://www.firstcitizens.com/small-business/insights/finance/sba-express-loans-for-growing-businesses",
    phase: "Program review",
    action:
      "Prepare business operating-history records and ask the SBA lender which program requirements and exceptions apply.",
    limitation:
      "October 26, 2026 guidance describes one year as typical, not a universal minimum or rejection threshold.",
  },
  {
    seed: "fifththird-truly-simple-2026-launch-terms",
    version: "2026-09-01",
    product: "028cd1c2-d1a3-4322-9ce2-33944158fafe",
    source:
      "https://ir.53.com/news/news-details/2026/Fifth-Third-Launches-Truly-Simple-Credit-Card-Helping-Customers-Save-on-Interest-and-Simplify-Their-Finances/default.aspx",
    phase: "Request planning",
    action:
      "Compare existing debt and planned repayment with the current introductory APR offer and the variable rate after the promotional period.",
    limitation:
      "September 1, 2026 launch describes an 18-month promotional period, not a guaranteed current offer, limit or approval.",
  },
  {
    seed: "americu-signature-membership-preparation-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "38f0882e-e122-4e84-8bef-a5c76c010574",
    source: "https://www.americu.org/become-a-member/",
    phase: "Application",
    action: "Confirm the card-specific application route and membership options with AmeriCU.",
    limitation:
      "Undated membership page; do not infer eligibility from personal characteristics or assume card approval.",
  },
  {
    seed: "nfcu-gorewards-prequal-dti",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "5472c1e4-8b84-49dd-94e6-2233ba59164e",
    source: "https://www.navyfederal.org/loans-cards/credit-cards/go-rewards.html",
    phase: "Application",
    action:
      "Confirm the member prequalification route and whether it uses a soft inquiry. Review verified monthly debt and income before a formal application.",
    limitation: "Undated policy; no published DTI cutoff or guarantee of approval.",
  },
  {
    seed: "chase-freedom-unlimited-repeat-offer-20261130",
    version: "Undated current offer; checked 2026-11-30",
    product: "6856d793-59f5-44a1-9c15-631bc512fa46",
    source: "https://creditcards.chase.com/cash-back-credit-cards/freedom/unlimited",
    phase: "Application",
    action:
      "Check current same-card ownership and the date of any previous same-card new-member bonus with Chase before pursuing the advertised offer.",
    limitation:
      "Undated offer-specific terms; do not apply the 24-month offer restriction to other cards or all Chase applications.",
  },
  {
    seed: "elan-unlimited-cash-2026-launch-terms",
    version: "2026-10-05",
    product: "6b65e093-59c2-4219-ab1f-dcd6f30eb900",
    source:
      "https://www.elanfinancialservices.com/credit-card/news-and-community/unlimited-cash-card.html",
    phase: "Account servicing",
    action:
      "Confirm the partner institution and current rewards agreement; review the open-account and good-standing requirements for earning rewards.",
    limitation:
      "October 5, 2026 launch terms concern rewards, not initial eligibility or a credit limit.",
  },
  {
    seed: "bofa-unlimited-cash-prequal-channel-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "6cbc5fc2-22f9-46f0-ab3e-9a2bef261c4f",
    source: "https://www.bankofamerica.com/credit-cards/products/unlimited-cash-back-credit-card/",
    phase: "Application",
    action:
      "Review the available prequalification route separately from the formal card application and confirm the inquiry type before proceeding.",
    limitation:
      "Undated product page; prequalification does not guarantee approval or a particular inquiry type.",
  },
  {
    seed: "fnbo-evergreen-application-credit-history",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "ff496a06-d378-4554-965c-7d6f354461eb",
    source: "https://www.firstbankcard.com/lynx/api/v1/lynx/soct/XK6RTT9FBSJ5Z",
    phase: "Application",
    action:
      "Review the exact card offer and accurate credit history with the issuer, including which card variant is being offered.",
    limitation: "Undated terms; no disclosed numerical cutoff, bureau, or scoring version.",
  },
  {
    seed: "audit-2026-11-29-keybank-pricing-780",
    version: "2026-11-27",
    product: "0512d19e-e6bd-4157-9c09-0a8bce9927b1",
    source: "https://www.key.com/personal/loans-lines/personal-line-of-credit.html",
    phase: "Request planning",
    action:
      "Ask KeyBank which current pricing tier applies to the requested line and compare the disclosed rate with affordable repayment.",
    limitation:
      "November 27, 2026 pricing disclosure; FICO 780 concerns the lowest rate, not a minimum approval score.",
  },
  {
    seed: "fnbo-2026-personal-line-offer-region",
    version: "2026-11-02",
    product: "236f6ddf-7522-4154-86a5-2f7ba5feadcc",
    source: "https://www.fnbo.com/personal-banking/personal-loans",
    phase: "Application",
    action:
      "Confirm residence in the advertised lending area and the exact introductory offer with FNBO before applying.",
    limitation:
      "November 2, 2026 pricing and offer disclosure; listed states do not establish universal product eligibility.",
  },
  {
    seed: "americu-2026-personal-line-pricing",
    version: "2026-11-29",
    product: "4f83773c-0064-468c-a89e-8281907f9975",
    source: "https://www.americu.org/current-rates/",
    phase: "Request planning",
    action:
      "Confirm the current line amount, APR and repayment terms with AmeriCU before comparing a request to the advertised maximum.",
    limitation:
      "November 29, 2026 rate disclosure; the marketed $5,000 maximum is not a promised limit.",
  },
  {
    seed: "dollar-personal-loc-advance-scope-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "72111d6d-3a97-4ada-8700-fb39307b997a",
    source: "https://dollar.bank/personal/borrowing/personal-loans",
    phase: "Request planning",
    action:
      "Ask the lender about the revolving line's minimum advance, variable rate and repayment schedule.",
    limitation:
      "Undated disclosure; the $50 minimum advance is not a minimum approved credit limit.",
  },
  {
    seed: "nihfcu-2026-personal-line-qualifications",
    version: "2026-10-30",
    product: "859e7ec7-b257-4b95-aec2-826d81461e52",
    source: "https://www.nihfcu.org/personal/loans-credit-cards/consumer-loans/loans-lines/",
    phase: "Request planning",
    action:
      "Confirm the offered APR, payment method and any automatic-debit discount; compare repayment costs without assuming the lowest advertised rate.",
    limitation:
      "October 30, 2026 pricing disclosure; no published approval cutoff or full APR range.",
  },
  {
    seed: "amex-graphite-2026-launch-scope",
    version: "2026-03-25",
    product: "e8e69801-4126-43ef-a0f5-de1b6bb52eb8",
    source:
      "https://www.americanexpress.com/en-us/newsroom/products-services/american-express-unveils-new-graphite-business-cash-unlimited-card/",
    phase: "Request planning",
    action:
      "Confirm current product availability and distinguish spending capacity from a stated credit limit when comparing business funding.",
    limitation:
      "March 25, 2026 launch; no disclosed initial credit-limit formula or approval threshold.",
  },
  {
    seed: "keybank-2026-cash-financial-review",
    version: "2026-11-29",
    product: "ea402b1e-d9bf-4805-b213-5d21f47c43b4",
    source:
      "https://online1.keybank.com/dcm/GetEdasDisclosure?action=special&bn=101&name=KeyBank+Business+CashBack+MasterCard+Cardholder+Agreement.xml&output=html_complete&pa=INST&pd=101&pg=CCA&sp=SBCR",
    phase: "Account servicing",
    action:
      "Prepare to maintain business financial records and respond to financial statement requests under the current card agreement.",
    limitation:
      "November 29, 2026 agreement reference; ongoing account obligations are not initial application cutoffs.",
  },
  {
    seed: "keybank-2026-rewards-financial-review",
    version: "2026-11-25",
    product: "84152182-9c22-48f1-b630-de32e225d475",
    source:
      "https://online1.keybank.com/dcm/GetEdasDisclosure?action=special&bn=101&name=KeyBank+Business+Rewards+MasterCard+CardMember+Agreement&output=html_complete&pa=INST&pd=1601&pg=CCA&sp=SBRR",
    phase: "Account servicing",
    action:
      "Review the current card agreement and plan to maintain business and any applicable guarantor financial statements for requested updates.",
    limitation:
      "November 25, 2026 agreement reference; no universal guarantor requirement or minimum score is inferred.",
  },
  {
    seed: "truist-2026-cash-credit-verification",
    version: "2026-10-01",
    product: "3de7896c-d471-4c96-8d37-3243babb2cea",
    source: "https://www.truist.com/small-business/credit-cards/business-cash-rewards/disclosures",
    phase: "Application",
    action:
      "Review the issuer's identity and credit verification terms and prepare any requested organization or representative documents.",
    limitation:
      "October 2026 product-specific disclosure; no exact bureau, score model, pull type or universal document list.",
  },
  {
    seed: "truist-2026-premium-credit-verification",
    version: "2026-10-01",
    product: "0748079d-f956-4210-9cd9-fc301c21aa5f",
    source:
      "https://www.truist.com/small-business/credit-cards/business-premium-rewards/disclosures",
    phase: "Application",
    action:
      "Review the issuer's identity and credit verification terms and prepare any requested organization or representative documents.",
    limitation:
      "October 2026 product-specific disclosure; no exact bureau, score model, pull type or universal document list.",
  },
  {
    seed: "truist-2026-travel-credit-verification",
    version: "2026-10-01",
    product: "d53a13c5-daea-493f-899f-462138066d22",
    source:
      "https://www.truist.com/small-business/credit-cards/business-travel-rewards/disclosures",
    phase: "Application",
    action:
      "Review the issuer's identity and credit verification terms and prepare any requested organization or representative documents.",
    limitation:
      "October 2026 product-specific disclosure; no exact bureau, score model, pull type or universal document list.",
  },
  {
    seed: "zions-2026-cash-credit-investigation",
    version: "2026-05-01",
    product: "728fc620-9611-4405-9800-91ff6fc098a5",
    source:
      "https://www.zionsbank.com/content/dam/zbna/disclosures/localized/zfnb/business/business-credit/business-credit-card-agreementut.pdf",
    phase: "Account servicing",
    action:
      "Review the current agreement and prepare to provide updated financial statements or application information if requested.",
    limitation:
      "May 1, 2026 agreement reference; named guarantor provisions do not establish a universal guarantee or initial approval condition.",
  },
  {
    seed: "zions-2026-rate-credit-investigation",
    version: "2026-05-01",
    product: "8bb6b4a9-a2ba-4300-a18c-8286649b6c07",
    source:
      "https://www.zionsbank.com/content/dam/zbna/disclosures/localized/zfnb/business/business-credit/business-credit-card-agreementut.pdf",
    phase: "Account servicing",
    action:
      "Review the current agreement and prepare to provide updated financial statements or application information if requested.",
    limitation:
      "May 1, 2026 agreement reference; named guarantor provisions do not establish a universal guarantee or initial approval condition.",
  },
  {
    seed: "zions-2026-rewards-credit-investigation",
    version: "2026-05-01",
    product: "52fb197d-a48b-4266-aa31-a79f9d8e720f",
    source:
      "https://www.zionsbank.com/content/dam/zbna/disclosures/localized/zfnb/business/business-credit/business-credit-card-agreementut.pdf",
    phase: "Account servicing",
    action:
      "Review the current agreement and prepare to provide updated financial statements or application information if requested.",
    limitation:
      "May 1, 2026 agreement reference; named guarantor provisions do not establish a universal guarantee or initial approval condition.",
  },
  {
    seed: "happymoney-2026-inquiry-and-use",
    version: "2026-09-16",
    product: "e74ec2bc-8d71-43da-997b-9a848c615c38",
    source: "https://happymoney.com/articles/credit-check-in-2026",
    phase: "Application",
    action:
      "Confirm the current soft rate-check and formal signing inquiry stages, and review whether the intended personal or household use is permitted.",
    limitation:
      "September 16, 2026 article disclosure; no guaranteed approval or exact hard-pull bureau.",
  },
  {
    seed: "nihfcu-2026-personal-loan-qualifications",
    version: "2026-10-30",
    product: "bb5508c1-ff0f-4edb-ab7c-2d19b9da03d3",
    source: "https://www.nihfcu.org/personal/loans-credit-cards/consumer-loans/loans-lines/",
    phase: "Request planning",
    action:
      "Compare the actual loan quote and repayment cost; confirm any automatic-debit pricing discount before accepting terms.",
    limitation:
      "October 30, 2026 pricing disclosure; lowest rates and discounts are not approval criteria.",
  },
  {
    seed: "americu-2026-personal-unsecured-pricing",
    version: "2026-11-29",
    product: "de60a76f-80a7-460f-800c-e2e127a0d2a1",
    source: "https://www.americu.org/current-rates/",
    phase: "Request planning",
    action:
      "Confirm the actual offered amount, term and rate with AmeriCU and assess repayment affordability.",
    limitation:
      "November 29, 2026 rate disclosure; marketed amounts up to $50,000 are not applicant-specific estimates.",
  },
  {
    seed: "sofi-2026-q3-underwriting",
    version: "2026-11-05",
    product: "88a93b69-7b1b-46bc-862d-0580079fe1f7",
    source: "https://www.sec.gov/Archives/edgar/data/1818874/000181887426000070/sofi-20260930.htm",
    phase: "Application",
    action:
      "Prepare accurate income, expenses and repayment-capacity information for lender review.",
    limitation:
      "November 5, 2026 company disclosure; no public cash-flow formula, numerical cutoff, bureau or exact model is established.",
  },
  {
    seed: "citizens-2026-platinum-offer",
    version: "November 2026; rates as of November 2",
    product: "835d9437-df3a-4fbe-b5ec-59418ec2e8ec",
    source:
      "https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf",
    phase: "Application",
    action:
      "Confirm whether the business already has a Citizens Business Mastercard and whether the current offer is available to the business.",
    limitation:
      "November 2026 disclosure; new-account offer restrictions are distinct from general card approval and the scoped guarantee rule.",
  },
  {
    seed: "citizens-2026-everyday-offer",
    version: "November 2026; rates as of November 2",
    product: "fc04799e-0668-4b39-b68e-3eae517155b9",
    source:
      "https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf",
    phase: "Application",
    action:
      "Confirm existing Citizens business card relationships and the exact current new-account offer with the issuer.",
    limitation: "November 2026 disclosure; offer terms are not a universal approval restriction.",
  },
  {
    seed: "fnbo-evergreen-business-offer-region-limit-20261130",
    version: "Undated current offer; checked 2026-11-30",
    product: "3143314c-a041-4e08-a751-4234720f32d3",
    source: "https://www.fnbo.com/small-business/credit-cards/evergreen",
    phase: "Request planning",
    action:
      "Confirm regional and application-channel availability and the current advertised credit limit range with FNBO.",
    limitation: "Undated offer; the published maximum is not a promised applicant-specific limit.",
  },
  {
    seed: "amex-blue-business-cash-current-product-list-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "398cc09d-c632-4344-bfbb-92ca6c115732",
    source: "https://www.americanexpress.com/us/credit-cards/business/business-credit-cards/",
    phase: "Application",
    action:
      "Confirm the current Blue Business Cash offer and application terms directly with American Express.",
    limitation:
      "Undated product listing; availability does not establish underwriting eligibility.",
  },
  {
    seed: "bofa-unsecured-line-official-current-ownership",
    version: "Official page checked 2026-11-30; publication/effective date unknown",
    product: "d977add7-50f8-4e22-9fea-7f3045f3a867",
    source: "https://business.bankofamerica.com/en/business-loans/unsecured-line-of-credit",
    phase: "Application",
    action:
      "Prepare documentation of the business's operating history under its current ownership and confirm the exact unsecured line program.",
    limitation:
      "Undated policy; current-ownership duration is not generic business age, and cash-secured line terms are separate.",
  },
  {
    seed: "firstcitizens-equityline-application-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "418fb10b-d5a8-45aa-8171-b7d9a5f8a1c7",
    source:
      "https://www.firstcitizens.com/small-business/credit-financing/business-financing/business-line-of-credit",
    phase: "Application",
    action:
      "Contact the branch about the Business EquityLine application route and confirm any collateral and short-term funding requirements.",
    limitation:
      "Undated product disclosure; do not assume collateral type or qualification for other lines.",
  },
  {
    seed: "firstcitizens-capital-line-application-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "fdc3a9d1-6443-4922-a33b-624f5353a6b2",
    source:
      "https://www.firstcitizens.com/small-business/credit-financing/business-financing/business-line-of-credit",
    phase: "Application",
    action:
      "Confirm the branch application route and prepare the business's short-term or seasonal working-capital request.",
    limitation: "Undated Capital Line disclosure; no minimum revenue or score is established.",
  },
  {
    seed: "firstcitizens-capital-manager-application-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "31cf3e98-8420-4811-ac90-12dfb4bde78b",
    source:
      "https://www.firstcitizens.com/small-business/credit-financing/business-financing/business-line-of-credit",
    phase: "Application",
    action:
      "Confirm the Capital Manager branch application and prepare a description of the intended seasonal or operating use.",
    limitation: "Undated product disclosure; do not transfer another line's criteria.",
  },
  {
    seed: "fnbo-business-loc-advisor-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "902dc96b-1cf4-4271-9963-a78164dbb3e9",
    source: "https://www.fnbo.com/small-business/loans",
    phase: "Application",
    action:
      "Prepare the working-capital need and discuss the appropriate small business line with an FNBO advisor.",
    limitation:
      "Undated page; no numerical underwriting requirements or SBA eligibility are established.",
  },
  {
    seed: "huntington-business-loc-application-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "099ffb21-ed02-4fcd-ba05-b09258607f82",
    source: "https://www.huntington.com/SmallBusiness/loans/business-line-of-credit",
    phase: "Application",
    action:
      "Confirm the branch-assisted Business Line of Credit application process and the documentation the banker requires.",
    limitation:
      "Undated disclosure; branch assistance does not establish approval or a credit threshold.",
  },
  {
    seed: "key-business-loc-scope-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "99a2294a-0e01-4f60-a010-7777d35ffdb2",
    source:
      "https://www.key.com/small-business/banking/loans-lines/small-business-lines-credit.html",
    phase: "Request planning",
    action:
      "Ask KeyBank which secured or unsecured line and renewal terms fit the request; confirm any required collateral.",
    limitation:
      "Undated marketing range and annual renewal terms are not an approved limit or universal collateral requirement.",
  },
  {
    seed: "mtb-baloc-terms-purpose-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "c663fb90-1023-470c-8060-9d248d3d4f95",
    source: "https://www.mtb.com/business/business-financing/small-business-lines-of-credit",
    phase: "Request planning",
    action:
      "Confirm that the request and intended use fit the current Business Access Line offer, including any existing M&T credit refinancing restrictions.",
    limitation:
      "Undated advertised terms; they do not establish eligibility across all M&T financing programs.",
  },
  {
    seed: "mtb-flexline-terms-purpose-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "bf61c519-2cb0-4360-9999-9f961c38ed6b",
    source: "https://www.mtb.com/business/business-financing/small-business-lines-of-credit",
    phase: "Request planning",
    action:
      "Confirm the FlexLine channel, business purpose, current request range and any restrictions on refinancing existing credit.",
    limitation: "Undated offer terms; not a promised limit or a restriction on all M&T products.",
  },
  {
    seed: "truist-small-business-loc-collateral-scope-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "d18aa212-77b3-4a89-8e4e-b677639de8aa",
    source: "https://www.truist.com/small-business/loans",
    phase: "Request planning",
    action:
      "Confirm the requested amount, repayment terms and whether collateral is needed for the specific small business line.",
    limitation:
      "Undated disclosure; published maximums are not offers, and Simple Business Loan revenue arithmetic does not apply.",
  },
  {
    seed: "wf-businessline-guarantee-ownership",
    version: "Policy date not established; checked 2026-11-30",
    product: "759d5708-4705-4494-97cb-0b847876e520",
    source: "https://www.wellsfargo.com/biz/business-credit/lines-of-credit/",
    phase: "Application",
    action:
      "Review the business ownership schedule and ask the lender which owners must guarantee the BusinessLine and whether exceptions apply.",
    limitation:
      "Undated policy; no automatic guarantee requirement, exclusion or legal commitment is inferred.",
  },
  {
    seed: "bofa-term-official-current-ownership",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "9f1a6690-4a9c-419f-8cc6-24765690f6d0",
    source: "https://business.bankofamerica.com/en/business-loans/unsecured-loan",
    phase: "Application",
    action:
      "Prepare current-ownership and operating-history documentation for the unsecured Business Advantage Term Loan.",
    limitation:
      "Undated policy reference; use the separate active rule only if its scope and verified inputs are satisfied.",
  },
  {
    seed: "fnbo-business-term-advisor-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "5149158b-af88-4f3e-a367-e4b7917d832c",
    source: "https://www.fnbo.com/small-business/loans",
    phase: "Application",
    action:
      "Prepare the one-time financing purpose, requested amount and intended repayment plan for an FNBO small business advisor.",
    limitation:
      "Undated product disclosure; no SBA or commercial eligibility criteria are implied.",
  },
  {
    seed: "mtb-term-financial-profile-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "1743e520-7b00-4d8d-86e2-63242fee8909",
    source: "https://www.mtb.com/business/business-financing/small-business-term-loans",
    phase: "Application",
    action:
      "Prepare business financial records and the financing purpose; confirm term structure and collateral with the banker.",
    limitation: "Undated page; collateral is product-dependent, not universal.",
  },
  {
    seed: "sofi-sbl-2026-offer-repayment",
    version: "Updated last week as displayed 2026-11-30; precise date requires owner verification",
    product: "a4a67bc0-332e-4272-8688-30298ea040bb",
    source:
      "https://support.sofi.com/hc/en-us/articles/everything-you-need-to-know-about-small-business-loans",
    phase: "Request planning",
    action:
      "Confirm an actual working-capital offer, the fixed fee and scheduled ACH repayment obligations before considering a draw.",
    limitation:
      "Relative update date is not a precise policy date; no offer, draw availability or repayment terms are guaranteed.",
  },
  {
    seed: "chase-my-loan-offer-specific-conditions",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "136335d3-b978-4a6a-ac59-b06fa6c16117",
    source: "https://www.chase.com/personal/credit-cards/mychaseloan",
    phase: "Request planning",
    action:
      "Check the existing card account for an actual My Chase Loan offer and compare its disclosed repayment terms with alternatives.",
    limitation: "Undated card-feature terms; not a separate personal loan or a guaranteed offer.",
  },
  {
    seed: "dollar-personal-term-application-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "79929431-b9a8-4ad1-a889-655aa662b17d",
    source: "https://dollar.bank/personal/borrowing/personal-loans",
    phase: "Application",
    action:
      "Confirm the current online route for the unsecured fixed-rate Personal Term Loan and review the one-time borrowing purpose.",
    limitation: "Undated page; revolving line and secured loan terms do not transfer.",
  },
  {
    seed: "fnbo-personal-loans-credit-factors-20261130",
    version: "Undated current page; checked 2026-11-30",
    product: "29b9620e-d73d-45c6-8a67-ce988b5d2a33",
    source: "https://www.fnbo.com/personal-banking/personal-loans",
    phase: "Application",
    action:
      "Prepare accurate income and requested amount information and confirm credit and repayment requirements directly with FNBO.",
    limitation:
      "Undated policy; no exact score cutoff or personal-line offer geography is established.",
  },
  {
    seed: "truist-personal-application-preparation-20261130",
    version: "Undated policy; checked 2026-11-30",
    product: "1a613854-4355-440d-bfa5-4f4da02f90ba",
    source: "https://www.truist.com/loans",
    phase: "Application",
    action:
      "Confirm unsecured-loan-specific documents and prepare the address, employment and financial history requested by the lender.",
    limitation: "Undated general guidance; the document list is not a universal underwriting rule.",
  },
  {
    seed: "amex-bloc-fico660",
    version: "Policy date not established; checked 2026-11-30",
    product: "216c1d91-903e-4d57-8319-73347a56a9b4",
    source: "https://www.americanexpress.com/en-us/business/business-line-of-credit/",
    phase: "Application",
    action:
      "Ask Amex to identify the applicable FICO model, bureau, current minimum and any higher threshold for this business line.",
    limitation: "Model, bureau and policy date not established; no FICO 8 substitution.",
  },
  {
    seed: "amex-bloc-operating-12m",
    version: "Policy date not established; checked 2026-11-30",
    product: "216c1d91-903e-4d57-8319-73347a56a9b4",
    source: "https://www.americanexpress.com/en-us/business/business-line-of-credit/",
    phase: "Application",
    action:
      "Confirm the business start date and Amex's current operating-history requirement for this exact line.",
    limitation: "Official current requirement; policy version date not established.",
  },
  {
    seed: "bestegg-2025-11-21-both-loans-balance-scope",
    version: "2025-11-21",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source:
      "https://support.bestegg.com/hc/en-us/articles/115002660251-Can-I-get-another-loan-or-refinance-my-current-loan",
    phase: "Request planning",
    action:
      "Confirm whether both balances include proposed principal before calculating any combined exposure.",
    limitation:
      "Confirm balance measurement and treatment of proposed principal with Best Egg; current product wording differs. Do not enforce a proposed-amount formula.",
  },
  {
    seed: "bestegg-personal-state-availability",
    version: "Policy date not established; checked 2026-11-30",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source: "https://www.bestegg.com/personal-loans/",
    phase: "Application",
    action:
      "Confirm current state and territory availability directly with Best Egg, including Nebraska.",
    limitation:
      "Official current restrictions; exact policy publication date not established. Do not treat inferred state list as approval.",
  },
  {
    seed: "bestegg-second-loan-exposure",
    version: "Policy date not established; checked 2026-11-30",
    product: "bd4f1265-001b-457a-b2e9-03838b7f0965",
    source: "https://www.bestegg.com/personal-loans/",
    phase: "Request planning",
    action:
      "Confirm the lender's definition and timing of existing balances before assessing a second loan.",
    limitation: "Official page; date and exact exposure evaluator not established.",
  },
  {
    seed: "chase-bloc-business-location-exceptions",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/banking/loans/business-line-of-credit",
    phase: "Program review",
    action: "Confirm the business location and whether a relationship-manager exception applies.",
    limitation: "Exceptions preclude universal hard rule without scoped evaluator.",
  },
  {
    seed: "chase-bloc-primary-account-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/support/banking/bloc-faqs",
    phase: "Application",
    action:
      "Confirm whether an existing qualifying Chase account is needed or can be opened during the application.",
    limitation:
      "No exact account-readiness evaluator or dated policy. Do not infer denial for not already having an account.",
  },
  {
    seed: "chase-bloc-primary-guarantors-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/support/banking/bloc-faqs",
    phase: "Application",
    action:
      "Confirm the ownership structure, all required guarantors and inquiry disclosures with Chase.",
    limitation:
      "Not a universal guarantee or minimum applicant ownership rule; requires exact ownership and all-guarantor evidence. Publication date not established.",
  },
  {
    seed: "chase-bloc-primary-ownership-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/support/banking/bloc-faqs",
    phase: "Application",
    action:
      "Prepare records of majority ownership and management continuity; verify the current requirement with Chase.",
    limitation:
      "Requires exact ownership and management continuity, not general business duration. Publication date not established.",
  },
  {
    seed: "chase-bloc-primary-score-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "b9ebb396-2b8c-41f5-b660-679bc9cc7df0",
    source: "https://www.chase.com/business/support/banking/bloc-faqs",
    phase: "Application",
    action:
      "Confirm the exact applicable FICO model, bureau and current line-of-credit score requirement.",
    limitation:
      "FICO version and exact bureau not specified; credit freeze instructions do not establish scoring bureau. Publication date also unknown.",
  },
  {
    seed: "chase-term-primary-ownership-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "4bb750ae-5a90-49f4-9d16-0b666b263a1e",
    source: "https://www.chase.com/business/banking/loans",
    phase: "Application",
    action:
      "Prepare records of majority ownership and management continuity for the term-loan application.",
    limitation:
      "Requires exact ownership and management continuity; publication date not established.",
  },
  {
    seed: "chase-term-primary-score-2026-11",
    version: "Undated policy; retrieved 2026-11-30",
    product: "4bb750ae-5a90-49f4-9d16-0b666b263a1e",
    source: "https://www.chase.com/business/banking/loans",
    phase: "Application",
    action: "Confirm the term-loan score model, bureau and current threshold with Chase.",
    limitation:
      "No exact scoring version or bureau; publication date not established. Do not substitute FICO 8 or a different model.",
  },
  {
    seed: "dcu-signature-deposit-discount",
    version: "Policy date not established; checked 2026-11-30",
    product: "cd46ee8c-b403-4ce6-a974-99279b5a385d",
    source: "https://www.dcu.org/borrow/personal-loans/signature-personal-loans.html",
    phase: "Request planning",
    action:
      "Ask DCU which recurring deposits and payment methods qualify for the advertised rate discount.",
    limitation: "Pricing discount only; no mandatory deposit underwriting rule.",
  },
  {
    seed: "happymoney-2026-checking-account-disclosure",
    version: "Article dated 2026-09-16; shared disclosure policy date unknown",
    product: "e74ec2bc-8d71-43da-997b-9a848c615c38",
    source: "https://happymoney.com/articles/credit-check-in-2026",
    phase: "Funding",
    action:
      "Confirm the current Payoff Loan checking-account prerequisite; do not collect account numbers.",
    limitation:
      "Retained prerequisite; shared footer does not independently establish policy effective date or exact Payoff Loan version.",
  },
  {
    seed: "happymoney-income-verification",
    version: "Policy date not established; checked 2026-11-30",
    product: "e74ec2bc-8d71-43da-997b-9a848c615c38",
    source: "https://happymoney.com/getting-approved",
    phase: "Application",
    action:
      "Prepare documentation of a steady individual income source and confirm the lender's accepted evidence.",
    limitation: "Official current page; no publication date or precise income threshold.",
  },
  {
    seed: "keybank-preferred-line-online-relationship",
    version: "Official page checked 2026-11-30; publication/effective date unknown",
    product: "0512d19e-e6bd-4157-9c09-0a8bce9927b1",
    source: "https://www.key.com/personal/loans-lines/personal-line-of-credit.html",
    phase: "Application",
    action:
      "Confirm the online relationship requirement and whether an alternate application channel is available.",
    limitation: "Policy date not established; separate online-channel scope needed.",
  },
  {
    seed: "keybank-unsecured-loan-lowest-rate-780",
    version: "Official page checked 2026-11-30; publication/effective date unknown",
    product: "952a4995-75ef-433c-ae4d-99e8e29cd367",
    source: "https://www.key.com/personal/loans-lines/unsecured-personal-loan.html",
    phase: "Request planning",
    action:
      "Ask KeyBank which score model and other conditions apply to the lowest advertised rate.",
    limitation: "Pricing only; date and exact score version/bureau not established.",
  },
  {
    seed: "mtb-baloc-group-credit-review-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "c663fb90-1023-470c-8060-9d248d3d4f95",
    source: "https://www.mtb.com/business/business-financing/small-business-lines-of-credit",
    phase: "Request planning",
    action:
      "Ask M&T whether group exposure including the request requires additional documentation or approvals.",
    limitation: "Additional review is discretionary; not an automatic maximum exposure.",
  },
  {
    seed: "nfcu-gobiz-current-faq-limit-cap-unconfirmed",
    version: "Publication/effective date unknown; checked 2026-11-30",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://www.navyfederal.org/services/business/faqs.html",
    phase: "Request planning",
    action: "Confirm whether any membership-age limit cap applies to the actual GO BIZ offer.",
    limitation:
      "Omission does not establish rescission or prove a current cap. Confirm any membership-related cap directly with the lender before relying on it.",
  },
  {
    seed: "nfcu-gobiz-faq-guarantee-bureau",
    version: "Policy publication date not established; checked 2026-11-30",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://employeeinfo.navyfederal.org/content/nfo/en/home/services/business/faqs.html",
    phase: "Application",
    action:
      "Confirm the card-specific guarantor requirements and personal credit inquiry disclosure with Navy Federal.",
    limitation: "Rate date does not date guarantee/bureau policy; score model and cutoffs unknown.",
  },
  {
    seed: "nfcu-gobiz-owner-membership-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "a3489c64-e3f8-4634-9e3c-beb97ac1bd90",
    source: "https://www.navyfederal.org/services/business/faqs.html",
    phase: "Program review",
    action:
      "Confirm and establish any required individual-owner and business memberships before applying.",
    limitation:
      "Do not infer member eligibility from applicant demographics; membership preparation only.",
  },
  {
    seed: "prosper-general-personal-bank-account-20261130",
    version: "Undated current disclosure; checked 2026-11-30",
    product: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    source:
      "https://help.prosper.com/hc/en-us/articles/210013873-Who-can-borrow-money-through-Prosper",
    phase: "Funding",
    action:
      "Confirm the account-type prerequisite for each applicable borrower without collecting account details.",
    limitation:
      "Application prerequisite only; source date unknown. Do not collect account details.",
  },
  {
    seed: "prosper-general-score-reference-20261130",
    version: "Undated policy; checked 2026-11-30",
    product: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
    source: "https://www.prosper.com/personal-loans",
    phase: "Application",
    action: "Ask Prosper which current scoring model, bureau and marketplace channel apply.",
    limitation:
      "No exact score model or bureau stated. Do not reuse Note Channel FICO 08 threshold.",
  },
  {
    seed: "truist-personal-credit-factors-20261130",
    version: "Undated policy; checked 2026-11-30",
    product: "1a613854-4355-440d-bfa5-4f4da02f90ba",
    source: "https://www.truist.com/loans",
    phase: "Application",
    action:
      "Prepare accurate debt and income information; confirm which credit and DTI measures Truist actually uses.",
    limitation: "No exact threshold or model/bureau stated.",
  },
  {
    seed: "wf-businessline-operating-6m",
    version: "Policy date not established; checked 2026-11-30",
    product: "759d5708-4705-4494-97cb-0b847876e520",
    source: "https://www.wellsfargo.com/biz/business-credit/lines-of-credit/",
    phase: "Application",
    action:
      "Confirm the operating-history requirement and any exception for this BusinessLine application.",
    limitation: "Official eligibility; exact policy date and exception applicability unconfirmed.",
  },
  {
    seed: "wf-businessline-typical-fico",
    version: "Policy date not established; checked 2026-11-30",
    product: "759d5708-4705-4494-97cb-0b847876e520",
    source: "https://www.wellsfargo.com/biz/business-credit/lines-of-credit/",
    phase: "Application",
    action:
      "Confirm the guarantor's applicable score model and current requirement rather than treating a typical profile as a cutoff.",
    limitation: "Typical profile only; exact model, bureau and policy date not established.",
  },
];

export interface PreparationCandidate {
  criterion?: string;
  seed_key: string;
  product_id: string;
  source_url: string;
  version_label: string | null;
  evidence_status: string;
  review_status: string;
  representable: boolean;
}

/** Match the stable source identity before checking its exact policy version. */
export function preparationRegistration(
  candidate: PreparationCandidate,
): PreparationNote | undefined {
  if (
    candidate.representable ||
    candidate.evidence_status !== "primary_source_pending_owner" ||
    !["pending", "kept_as_note"].includes(candidate.review_status)
  )
    return undefined;
  return PREPARATION_NOTES.find(
    (note) =>
      note.seed === candidate.seed_key &&
      note.product === candidate.product_id &&
      note.source === candidate.source_url,
  );
}

export function preparationNote(candidate: PreparationCandidate): PreparationNote | undefined {
  const note = preparationRegistration(candidate);
  if (!note || note.version !== candidate.version_label) return undefined;
  if (note.exactCriterion != null && note.exactCriterion !== candidate.criterion) return undefined;
  return note;
}

export function preparationVersionMismatch(candidate: PreparationCandidate): boolean {
  const note = preparationRegistration(candidate);
  return note != null && preparationNote(candidate) == null;
}

/** Published conditional arithmetic only; never an offer, approved amount or eligibility outcome. */
export function truistIllustrativeCap(
  monthlyGrossRevenue: number,
  completedOperatingMonths: number,
  nonprofit: boolean,
): number | null {
  if (
    !Number.isFinite(monthlyGrossRevenue) ||
    monthlyGrossRevenue < 0 ||
    !Number.isSafeInteger(completedOperatingMonths) ||
    completedOperatingMonths < 0
  )
    return null;
  const startup = completedOperatingMonths < 24;
  const cap = monthlyGrossRevenue * (startup || nonprofit ? 1 : 2);
  if (!Number.isFinite(cap)) return null;
  return startup ? Math.min(25000, cap) : cap;
}
