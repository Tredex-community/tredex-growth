import type { HealthReportData, Severity } from "../lib/health";

export const SEVERITY_TONE: Record<Severity, "critical" | "warning" | "info"> = {
  critical: "critical",
  warning: "warning",
  info: "info",
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Fix first",
  warning: "Improve",
  info: "Nice to have",
};

export function gradeTone(grade: HealthReportData["grade"]) {
  if (grade === "Strong") return "success" as const;
  if (grade === "Fair") return "warning" as const;
  return "critical" as const;
}

export function adminProductHref(productId: string) {
  const numeric = productId.split("/").pop();
  return `shopify://admin/products/${numeric}`;
}

export function ScoreLine({ report }: { report: Pick<HealthReportData, "score" | "grade" | "activeProducts"> }) {
  return (
    <s-stack direction="inline" gap="base" alignItems="center">
      <s-heading>{report.score} / 100</s-heading>
      <s-badge tone={gradeTone(report.grade)}>{report.grade}</s-badge>
      <s-text color="subdued">
        {report.activeProducts} active {report.activeProducts === 1 ? "product" : "products"} checked
      </s-text>
    </s-stack>
  );
}

export function TopFixList({ fixes }: { fixes: HealthReportData["topFixes"] }) {
  if (fixes.length === 0) {
    return <s-paragraph>No product issues found. Your listings are in good shape.</s-paragraph>;
  }
  return (
    <s-stack direction="block" gap="base">
      {fixes.map((fix) => (
        <s-box key={fix.id} padding="base" borderWidth="base" borderRadius="base">
          <s-stack direction="block" gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-badge tone={SEVERITY_TONE[fix.severity]}>{SEVERITY_LABEL[fix.severity]}</s-badge>
              <s-text type="strong">{fix.summary}</s-text>
            </s-stack>
            <s-text color="subdued">{fix.fix}</s-text>
          </s-stack>
        </s-box>
      ))}
    </s-stack>
  );
}
