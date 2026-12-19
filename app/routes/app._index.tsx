import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { GOALS } from "../lib/onboarding";
import { getProfile } from "../services/profile.server";
import { latestSync, syncStore } from "../services/sync.server";
import { latestHealthReport, runHealthCheck } from "../services/health.server";
import { ScoreLine, TopFixList } from "../components/HealthSummary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const [profile, sync, report] = await Promise.all([
    getProfile(shop),
    latestSync(shop),
    latestHealthReport(shop),
  ]);

  return {
    profile: profile
      ? {
          goal: GOALS.find((g) => g.value === profile.goal)?.label ?? profile.goal,
          monthlyBudget: profile.monthlyBudget,
          budgetCurrency: profile.budgetCurrency,
          countries: profile.countries,
        }
      : null,
    sync: sync
      ? {
          at: (sync.finishedAt ?? sync.startedAt).toISOString(),
          productCount: sync.productCount,
          orders30d: sync.orders30d,
          revenue30d: sync.revenue30d,
          currency: sync.currency ?? "USD",
        }
      : null,
    report: report
      ? {
          score: report.score,
          grade: report.grade,
          activeProducts: report.activeProducts,
          topFixes: report.topFixes.slice(0, 3),
        }
      : null,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  await syncStore(admin, session.shop);
  await runHealthCheck(session.shop);
  return { ok: true };
};

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export default function Home() {
  const { profile, sync, report } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const syncing = fetcher.state !== "idle";
  const syncNow = () => fetcher.submit({}, { method: "POST" });

  if (!profile) {
    return (
      <s-page heading="Welcome to Tredex Growth">
        <s-section heading="Get your store selling">
          <s-stack direction="block" gap="base">
            <s-paragraph>
              Answer five quick questions. We&apos;ll read your products, score how ready they
              are to sell, and show you the biggest fixes first.
            </s-paragraph>
            <s-stack direction="inline" gap="base">
              <s-button variant="primary" href="/app/onboarding">
                Start setup
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Tredex Growth">
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={syncNow}
        {...(syncing ? { loading: true } : {})}
      >
        Sync store
      </s-button>

      <s-section heading="Last 30 days">
        {sync ? (
          <s-stack direction="block" gap="small-200">
            <s-stack direction="inline" gap="large">
              <s-stack direction="block" gap="small-300">
                <s-text color="subdued">Orders</s-text>
                <s-heading>{sync.orders30d}</s-heading>
              </s-stack>
              <s-stack direction="block" gap="small-300">
                <s-text color="subdued">Sales</s-text>
                <s-heading>{money(sync.revenue30d, sync.currency)}</s-heading>
              </s-stack>
              <s-stack direction="block" gap="small-300">
                <s-text color="subdued">Products</s-text>
                <s-heading>{sync.productCount}</s-heading>
              </s-stack>
            </s-stack>
            <s-text color="subdued">Synced {new Date(sync.at).toLocaleString()}</s-text>
          </s-stack>
        ) : (
          <s-paragraph>Press Sync store to read your products and orders.</s-paragraph>
        )}
      </s-section>

      <s-section heading="Store health">
        {report ? (
          <s-stack direction="block" gap="base">
            <ScoreLine report={report} />
            <TopFixList fixes={report.topFixes} />
            <s-stack direction="inline" gap="base">
              <s-button href="/app/health">See every product</s-button>
            </s-stack>
          </s-stack>
        ) : (
          <s-paragraph>No health check yet. Press Sync store to run one.</s-paragraph>
        )}
      </s-section>

      <s-section slot="aside" heading="Your setup">
        <s-stack direction="block" gap="small-200">
          <s-text>Goal: {profile.goal}</s-text>
          <s-text>
            Ad budget: {money(profile.monthlyBudget, profile.budgetCurrency)} a month
          </s-text>
          <s-text>Selling to: {profile.countries}</s-text>
          <s-link href="/app/onboarding">Edit setup</s-link>
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="Creative studio">
        <s-stack direction="block" gap="small-200">
          <s-paragraph>Turn any product into ready-to-run ads in three sizes.</s-paragraph>
          <s-link href="/app/studio">Make an ad</s-link>
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="Coming next">
        <s-unordered-list>
          <s-list-item>Video ads in the creative studio</s-list-item>
          <s-list-item>Meta ads autopilot within your budget cap</s-list-item>
          <s-list-item>Weekly growth report by email and WhatsApp</s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
