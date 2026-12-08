type Rule = { id: string; product_id: string; approval_status: string };
type Candidate = {
  id: string;
  product_id: string;
  review_status: string;
  resulting_rule_id: string | null;
};

/** Presentation only. Never promote a source note to an engine rule. */
export function underwritingCriteria<R extends Rule, C extends Candidate>(
  productId: string,
  rules: readonly R[],
  candidates: readonly C[],
) {
  const productRules = rules.filter((r) => r.product_id === productId);
  const productSources = candidates.filter((c) => c.product_id === productId);
  const visibleRules = productRules.filter((r) => r.approval_status !== "rejected");
  const active = visibleRules.filter((r) => r.approval_status === "active");
  const notes = productSources.filter((c) => c.review_status === "kept_as_note");
  const linked = (ruleId: string) =>
    productSources.filter(
      (c) => c.review_status === "approved_active" && c.resulting_rule_id === ruleId,
    );
  const otherSources = productSources.filter(
    (c) =>
      c.review_status !== "kept_as_note" &&
      !(
        c.review_status === "approved_active" &&
        visibleRules.some((r) => r.id === c.resulting_rule_id)
      ),
  );
  return {
    active,
    notes,
    otherRules: visibleRules.filter((r) => r.approval_status !== "active"),
    otherSources,
    linked,
    total: active.length + notes.length,
  };
}
