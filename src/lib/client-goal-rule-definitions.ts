import {
  AMEX_PERSONAL_ID,
  amexPersonalInput,
  isAmexPersonalRule,
} from "./amex-personal-requirements";
import { REPEAT_POLICY, isRepeatPolicy } from "./repeat-policy";
import { SOFI_BUSINESS_ID, SOFI_RULES, isSofiRule, sofiPrefix } from "./sofi-requirements";
import { PROSPER_INQUIRY_INPUT, PROSPER_INQUIRY_PRODUCT } from "./prosper-inquiries";
import { PROSPER_HISTORY_KEY, historyPrefix } from "./prosper-history";
import { citizensGuaranteeScopeKey } from "./citizens-guarantee";
import {
  FIRST_CITIZENS_EXPRESS_ID,
  SBA_FOR_PROFIT_INPUT,
  SBA_FOR_PROFIT_KEY,
} from "./sba-express-program";
import type { GoalRuleDefinition } from "./goal-questions";

type ClientRule = Pick<GoalRuleDefinition, "rule_key" | "input_key" | "requires_verified_facts">;

const citizens = [
  ["835d9437-df3a-4fbe-b5ec-59418ec2e8ec", "Citizens Business Platinum Mastercard"],
  ["fc04799e-0668-4b39-b68e-3eae517155b9", "Citizens Everyday Points Business Mastercard"],
] as const;

/** The client RPC exposes active rule keys, not product metadata. Restore only exact,
 * known, database-scoped identities for displaying questions. This is not rule
 * activation, source verification, or authority to verify an answer. */
export function clientGoalRuleDefinitions(rules: readonly ClientRule[]): GoalRuleDefinition[] {
  return rules.map((rule) => {
    if (!rule.requires_verified_facts || !rule.input_key) return rule;
    const key = rule.input_key;
    if (
      (rule.rule_key === "max_inquiries" && key === PROSPER_INQUIRY_INPUT) ||
      (rule.rule_key === PROSPER_HISTORY_KEY && key === historyPrefix(PROSPER_INQUIRY_PRODUCT))
    )
      return {
        ...rule,
        product_id: PROSPER_INQUIRY_PRODUCT,
        product_name: "Prosper Personal Loan, Note Channel",
      };
    if (isRepeatPolicy(rule.rule_key) && key === REPEAT_POLICY[rule.rule_key].input)
      return { ...rule, product_id: REPEAT_POLICY[rule.rule_key].product };
    if (rule.rule_key === SBA_FOR_PROFIT_KEY && key === SBA_FOR_PROFIT_INPUT)
      return { ...rule, product_id: FIRST_CITIZENS_EXPRESS_ID };
    if (isAmexPersonalRule(rule.rule_key) && key === amexPersonalInput(rule.rule_key))
      return { ...rule, product_id: AMEX_PERSONAL_ID };
    if (isSofiRule(rule.rule_key) && key === sofiPrefix(rule.rule_key)) {
      const product = SOFI_RULES[rule.rule_key].product;
      return {
        ...rule,
        product_id: product,
        product_name:
          product === SOFI_BUSINESS_ID ? "SoFi Small Business Loan" : "SoFi Personal Loan",
      };
    }
    if (rule.rule_key === "requires_personal_guarantee") {
      const card = citizens.find(
        ([product]) =>
          citizensGuaranteeScopeKey(product) && key === "guarantee_" + product.replaceAll("-", ""),
      );
      if (card) return { ...rule, product_id: card[0], product_name: card[1] };
    }
    return rule;
  });
}
