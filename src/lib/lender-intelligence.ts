// Pure helpers for Section 08 lender intelligence. Observations never become rules or eligibility.
export const MIN_SAMPLE = 5;

export type Coverage = {
  lenderId: string;
  lender: string;
  products: number;
  activeRules: number;
  pendingCandidates: number;
  staleRules: number;
  productsWithCurrentRules: number;
  productsWithoutCurrentRules: number;
  productsWithConflictingRules: number;
  status: "no_products" | "no_active_rules" | "has_rules";
};

export function isRuleStale(
  verifiedOn: string,
  staleAfterDays: number,
  today = new Date(),
): boolean {
  const v = new Date(`${verifiedOn}T00:00:00Z`);
  const age = today.getTime() - v.getTime();
  return (
    !Number.isFinite(age) ||
    v.toISOString().slice(0, 10) !== verifiedOn ||
    age < 0 ||
    !Number.isSafeInteger(staleAfterDays) ||
    staleAfterDays <= 0 ||
    age > staleAfterDays * 86_400_000
  );
}

export type CoverageRule = {
  product_id: string;
  approval_status: string;
  verified_on: string;
  stale_after_days: number;
  effective_date?: string | null;
  rule_key?: string;
  bureau?: string | null;
  score_model?: string | null;
  lookback_months?: number | null;
  application_mode?: string | null;
  input_key?: string | null;
  threshold?: number | null;
  text_threshold?: string | null;
};

/** Review signals only: never resolve policy disagreement or change matching rules. */
export function conflictingRuleProducts(rules: CoverageRule[], today = new Date()): Set<string> {
  const groups = new Map<string, { product: string; values: Set<string> }>();
  for (const r of rules) {
    if (r.approval_status !== "active" || !r.rule_key || needsRuleRecheck(r, today)) continue;
    const scope = JSON.stringify([
      r.product_id,
      r.rule_key,
      r.bureau ?? null,
      r.score_model ?? null,
      r.lookback_months ?? null,
      r.application_mode ?? "any",
      r.input_key ?? null,
      r.rule_key === "allowed_states" ? null : (r.text_threshold ?? null),
    ]);
    const value = JSON.stringify([
      r.threshold ?? null,
      r.rule_key === "allowed_states"
        ? [
            ...new Set(
              (r.text_threshold ?? "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            ),
          ]
            .sort()
            .join(",")
        : null,
    ]);
    const group = groups.get(scope) ?? { product: r.product_id, values: new Set<string>() };
    group.values.add(value);
    groups.set(scope, group);
  }
  return new Set([...groups.values()].filter((g) => g.values.size > 1).map((g) => g.product));
}

export function ruleCoverage(
  lenders: { id: string; name: string }[],
  products: { id: string; lender_id: string }[],
  rules: CoverageRule[],
  candidates: { product_id: string; review_status: string }[],
  today = new Date(),
): Coverage[] {
  const conflicts = conflictingRuleProducts(rules, today);
  return lenders.map((l) => {
    const pids = new Set(products.filter((p) => p.lender_id === l.id).map((p) => p.id));
    const active = rules.filter((r) => pids.has(r.product_id) && r.approval_status === "active");
    const activeRules = active.length;
    const current = active.filter((r) => !needsRuleRecheck(r, today));
    const covered = new Set(current.map((r) => r.product_id)).size;
    return {
      lenderId: l.id,
      lender: l.name,
      products: pids.size,
      activeRules,
      pendingCandidates: candidates.filter(
        (c) => pids.has(c.product_id) && c.review_status === "pending",
      ).length,
      staleRules: activeRules - current.length,
      productsWithCurrentRules: covered,
      productsWithoutCurrentRules: pids.size - covered,
      productsWithConflictingRules: [...pids].filter((id) => conflicts.has(id)).length,
      status: pids.size === 0 ? "no_products" : activeRules === 0 ? "no_active_rules" : "has_rules",
    };
  });
}

/** Invalid or future effective dates cannot establish current evidence. */
function needsRuleRecheck(
  rule: { verified_on: string; stale_after_days: number; effective_date?: string | null },
  today: Date,
): boolean {
  if (isRuleStale(rule.verified_on, rule.stale_after_days, today)) return true;
  if (rule.effective_date == null) return false;
  const effective = new Date(`${rule.effective_date}T00:00:00Z`);
  return (
    !Number.isFinite(effective.getTime()) ||
    effective.toISOString().slice(0, 10) !== rule.effective_date ||
    effective.getTime() > today.getTime()
  );
}

/** Display a percentage only when the verified sample meets the privacy threshold. */
export function gatedPct(value: number | null, n: number, min = MIN_SAMPLE): string {
  const threshold = Number.isSafeInteger(min) ? Math.max(min, MIN_SAMPLE) : MIN_SAMPLE;
  if (!Number.isSafeInteger(n) || n < threshold) return `Hidden (fewer than ${threshold} verified)`;
  if (value == null || !Number.isFinite(value) || value < 0 || value > 100)
    return "Hidden (unverified or invalid aggregate)";
  return `${Math.round(value)}% of ${n} verified`;
}

export type HistoryRule = {
  id: string;
  product_id: string;
  rule_key: string;
  version: number;
  supersedes: string | null;
  approval_status: string;
  verified_on: string;
  stale_after_days: number;
  source_url: string;
  source_title: string;
  effective_date: string | null;
  created_at: string;
};
export type HistoryCandidate = {
  id: string;
  product_id: string;
  criterion: string;
  review_status: string;
  verified_on: string;
  source_url: string;
  source_title: string;
  reviewed_at: string | null;
  created_at: string;
};
export type HistoryEvent = {
  kind: "rule" | "source";
  id: string;
  date: string;
  title: string;
  status: string;
  url: string;
  freshness: "fresh" | "stale" | "not_applicable";
  detail: string;
};

/** Read-only, chronological (newest first) source and rule version history for one product. Never changes any rule. */
export function productHistory(
  productId: string,
  rules: HistoryRule[],
  candidates: HistoryCandidate[],
  today = new Date(),
): HistoryEvent[] {
  const ev: HistoryEvent[] = [];
  for (const r of rules.filter((x) => x.product_id === productId)) {
    ev.push({
      kind: "rule",
      id: r.id,
      date: r.created_at,
      title: `${r.rule_key} v${r.version}`,
      status: r.approval_status,
      url: r.source_url,
      freshness:
        r.approval_status === "active"
          ? needsRuleRecheck(r, today)
            ? "stale"
            : "fresh"
          : "not_applicable",
      detail: `${r.source_title} · verified ${r.verified_on}${r.effective_date ? ` · effective ${r.effective_date}` : ""}${r.supersedes ? " · supersedes earlier version" : ""}`,
    });
  }
  for (const c of candidates.filter((x) => x.product_id === productId)) {
    ev.push({
      kind: "source",
      id: c.id,
      date: c.reviewed_at ?? c.created_at,
      title: c.criterion,
      status: c.review_status,
      url: c.source_url,
      freshness: "not_applicable",
      detail: `${c.source_title} · source checked ${c.verified_on}`,
    });
  }
  return ev.sort((a, b) => b.date.localeCompare(a.date));
}
