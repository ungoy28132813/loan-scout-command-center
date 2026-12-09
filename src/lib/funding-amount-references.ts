/** Dated amount references for planning, not an approval model or underwriting rule. */
const prosperSource =
  "https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm";
const happyMoneySource =
  "https://www.nerdwallet.com/personal-loans/reviews/happy-money-personal-loans";
export const cardOriginationReference = {
  source: "https://www.philadelphiafed.org/surveys-and-data/2026-q2-large-bank",
  publishedOn: "2026-10-07",
  medians: [
    { scoreGroup: "Below 660", amount: 600 },
    { scoreGroup: "660–719", amount: 2700 },
    { scoreGroup: "720 or above", amount: 7000 },
  ],
} as const;

const prosperCaps = [
  { grade: "AA / A", cap: 50000 },
  { grade: "B", cap: 43000 },
  { grade: "C", cap: 41000 },
  { grade: "D", cap: 32000 },
  { grade: "E", cap: 20000 },
  { grade: "HR", cap: 13000 },
] as const;

function withinReferenceWindow(date: string, now: Date) {
  const age = now.getTime() - Date.parse(date);
  return Number.isFinite(age) && age >= 0 && age <= 180 * 86_400_000;
}

type Product = { id: string; product_type: string; amount_kind: string };
type Planning = { min: number; max: number; planningTarget: number };

export function currentCardOriginationReference(now: Date) {
  return withinReferenceWindow(cardOriginationReference.publishedOn, now)
    ? cardOriginationReference
    : null;
}

/** Exact Note Channel only; never infer Prosper's proprietary rating from bureau scores. */
export function prosperAmountScenarios(product: Product, planning: Planning | null, now: Date) {
  if (
    product.id !== "bcae0d72-ae30-4bec-8f61-b00d88055915" ||
    product.product_type !== "personal_loan" ||
    product.amount_kind !== "loan_cash" ||
    !withinReferenceWindow("2026-09-02", now)
  )
    return null;
  return {
    source: prosperSource,
    publishedOn: "2026-09-02",
    grades: prosperCaps.map(({ grade, cap }) => {
      const max = planning ? Math.min(planning.max, cap) : null;
      const overlap =
        planning && max != null && planning.min <= max
          ? { min: planning.min, max, target: Math.min(planning.planningTarget, max) }
          : null;
      return { grade, cap, overlap };
    }),
  };
}

/** A lender-reported typical range in a dated secondary source; not a cap or prediction. */
export function happyMoneyAmountReference(product: Product, now: Date) {
  return product.id === "e74ec2bc-8d71-43da-997b-9a848c615c38" &&
    product.product_type === "personal_loan" &&
    product.amount_kind === "loan_cash" &&
    withinReferenceWindow("2026-07-27", now)
    ? { source: happyMoneySource, publishedOn: "2026-07-27", min: 10000, max: 20000 }
    : null;
}

/** Scoped reported typical amounts are contextual, not lender approval limits. */
export function personalLoanTypicalComparison(
  product: Product,
  planning: Planning | null,
  now: Date,
) {
  const references = [
    {
      id: "bd4f1265-001b-457a-b2e9-03838b7f0965",
      source: "https://www.nerdwallet.com/personal-loans/reviews/best-egg-personal-loans",
      publishedOn: "2026-08-10",
      min: 10000,
      max: 20000,
    },
    {
      id: "e74ec2bc-8d71-43da-997b-9a848c615c38",
      source: happyMoneySource,
      publishedOn: "2026-07-27",
      min: 10000,
      max: 20000,
    },
    {
      id: "8f8fa2ae-17c0-42ec-a211-ddfc00f69686",
      source: "https://www.nerdwallet.com/personal-loans/reviews/prosper-personal-loans",
      publishedOn: "2026-07-27",
      min: 10000,
      max: 20000,
    },
    {
      id: "88a93b69-7b1b-46bc-862d-0580079fe1f7",
      source: "https://www.nerdwallet.com/personal-loans/reviews/sofi-personal-loans",
      publishedOn: "2026-07-27",
      min: 20000,
      max: 29000,
    },
  ];
  const reference = references.find((r) => r.id === product.id);
  if (
    !reference ||
    product.product_type !== "personal_loan" ||
    product.amount_kind !== "loan_cash" ||
    !withinReferenceWindow(reference.publishedOn, now)
  )
    return null;
  const low = planning ? Math.max(planning.min, reference.min) : null;
  const high = planning ? Math.min(planning.max, reference.max) : null;
  return {
    ...reference,
    overlap: low != null && high != null && low <= high ? { min: low, max: high } : null,
  };
}
