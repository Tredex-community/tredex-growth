import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { redirect, useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getProfile } from "../services/profile.server";
import { latestHealthReport, runHealthCheck } from "../services/health.server";
import { syncStore } from "../services/sync.server";
import {
  adminProductHref,
  ScoreLine,
  SEVERITY_LABEL,
  SEVERITY_TONE,
  TopFixList,
} from "../components/HealthSummary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const profile = await getProfile(session.shop);
  if (!profile) throw redirect("/app/onboarding");
  return { report: await latestHealthReport(session.shop) };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  await syncStore(admin, session.shop);
  await runHealthCheck(session.shop);
  return { ok: true };
};

export default function Health() {
  const { report } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const running = fetcher.state !== "idle";
  const checkAgain = () => fetcher.submit({}, { method: "POST" });

  return (
    <s-page heading="Store health">
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={checkAgain}
        {...(running ? { loading: true } : {})}
      >
        Check again
      </s-button>

      {!report ? (
        <s-section>
          <s-paragraph>
            No health check yet. Press Check again to read your products and score them.
          </s-paragraph>
        </s-section>
      ) : (
        <>
          <s-section heading="Overall score">
            <s-stack direction="block" gap="base">
              <ScoreLine report={report} />
              <s-text color="subdued">
                Last checked {new Date(report.createdAt).toLocaleString()}
                {report.draftProducts > 0
                  ? ` · ${report.draftProducts} draft ${report.draftProducts === 1 ? "product" : "products"} not scored`
                  : ""}
              </s-text>
            </s-stack>
          </s-section>

          {report.storeIssues.length > 0 && (
            <s-section heading="Store">
              <s-stack direction="block" gap="base">
                {report.storeIssues.map((issue) => (
                  <s-banner key={issue.id} tone={SEVERITY_TONE[issue.severity]} heading={issue.message}>
                    {issue.fix}
                  </s-banner>
                ))}
              </s-stack>
            </s-section>
          )}

          <s-section heading="Biggest wins first">
            <TopFixList fixes={report.topFixes} />
          </s-section>

          <s-section heading="Products" padding="none">
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Product</s-table-header>
                <s-table-header format="numeric">Score</s-table-header>
                <s-table-header listSlot="secondary">What to fix</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {report.products.map((product) => (
                  <s-table-row key={product.productId}>
                    <s-table-cell>
                      <s-link href={adminProductHref(product.productId)}>{product.title}</s-link>
                    </s-table-cell>
                    <s-table-cell>{product.score}</s-table-cell>
                    <s-table-cell>
                      {product.issues.length === 0 ? (
                        <s-badge tone="success">Looks good</s-badge>
                      ) : (
                        <s-stack direction="block" gap="small-300">
                          {product.issues.map((issue) => (
                            <s-text key={issue.id}>
                              <s-badge tone={SEVERITY_TONE[issue.severity]}>
                                {SEVERITY_LABEL[issue.severity]}
                              </s-badge>{" "}
                              {issue.message}
                            </s-text>
                          ))}
                        </s-stack>
                      )}
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          </s-section>
        </>
      )}
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
