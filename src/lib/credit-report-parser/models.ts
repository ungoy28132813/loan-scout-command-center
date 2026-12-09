/** Score model detection. Models are never inferred or substituted; unstated stays null. */
const MODELS: [RegExp, string][] = [
  [/\bfico\s*[®™]?\s*bankcard\s*(?:score\s*)?(?:version\s*)?8(?!\w|\.\d)/i, "FICO Bankcard 8"],
  [/\bfico\s*[®™]?\s*auto\s*(?:score\s*)?(?:version\s*)?8(?!\w|\.\d)/i, "FICO Auto 8"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?10\s*t(?!\w|\.\d)/i, "FICO 10T"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?10(?!\s*t\b|\w|\.\d)/i, "FICO 10"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?9(?!\w|\.\d)/i, "FICO 9"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?8(?!\w|\.\d)/i, "FICO 8"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?5(?!\w|\.\d)/i, "FICO 5 (Equifax)"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?4(?!\w|\.\d)/i, "FICO 4 (TransUnion)"],
  [/\bfico\s*[®™]?\s*(?:score\s*)?(?:version\s*)?2(?!\w|\.\d)/i, "FICO 2 (Experian)"],
  [/\bvantage\s?score\s*[®™]?\s*(?:(?:version|v)\s*)?3(?:\.0)?(?!\w|\.\d)/i, "VantageScore 3.0"],
  [/\bvantage\s?score\s*[®™]?\s*(?:(?:version|v)\s*)?4(?:\.0)?(?!\w|\.\d)/i, "VantageScore 4.0"],
];

export type ModelHit = { model: string | null; vague: boolean } | null;

/** Multiple distinct disclosures on the same line are ambiguous, not first-match wins. */
export function explicitModels(line: string): string[] {
  return MODELS.filter(([re]) => re.test(line)).map(([, name]) => name);
}

/** Returns the explicit model on a line; vague also covers conflicting or unsupported versions. */
export function modelIn(line: string): ModelHit {
  const hits = explicitModels(line);
  if (hits.length === 1) return { model: hits[0]!, vague: false };
  if (hits.length > 1 || /vantage\s?score|\bfico\b/i.test(line))
    return { model: null, vague: true };
  return null;
}

/** A named family is not an exact version. This contextual disclosure cannot enable matching. */
export function scoreFamilyDisclosure(lines: readonly string[]): string | null {
  const relevant = lines.filter((line) =>
    /credit score provided here uses a proprietary credit model designed by/i.test(line),
  );
  if (!relevant.length) return null;
  const families = new Set<string>();
  for (const line of relevant) {
    if (/vantage\s?score/i.test(line)) families.add("VantageScore");
    if (/\bfico\b/i.test(line)) families.add("FICO");
  }
  return families.size === 1 ? ([...families][0] ?? null) : null;
}
