/** November 2026 Citizens disclosure applies only to the two listed card channels. */
export const CITIZENS_GUARANTEE_SOURCE =
  "https://www.citizensbank.com/dam/73c97d99-dfe5-450c-b59a-b4ec014076b0/business-credit-card-disclosure-original-file.pdf";

// Old engine versions reject this non-null text threshold and return Unknown.
export const CITIZENS_GUARANTEE_VERSION = "citizens_guarantee_2026_11_scoped";

const scopedProducts = new Set([
  "835d9437-df3a-4fbe-b5ec-59418ec2e8ec",
  "fc04799e-0668-4b39-b68e-3eae517155b9",
]);

export function citizensGuaranteeScopeKey(productId: string | null | undefined): string | null {
  return productId && scopedProducts.has(productId)
    ? `guarantee_${productId.replaceAll("-", "")}_scope_confirmed`
    : null;
}
