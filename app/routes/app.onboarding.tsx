import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { CURRENCIES, GOALS, parseOnboarding } from "../lib/onboarding";
import { getProfile, saveProfile } from "../services/profile.server";
import { syncStore } from "../services/sync.server";
import { runHealthCheck } from "../services/health.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const profile = await getProfile(session.shop);
  return {
    isFirstTime: !profile,
    values: {
      sells: profile?.sells ?? "",
      audience: profile?.audience ?? "",
      countries: profile?.countries ?? "",
      monthlyBudget: profile ? String(profile.monthlyBudget) : "",
      budgetCurrency: profile?.budgetCurrency ?? "USD",
      goal: profile?.goal ?? "first_sales",
    },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const result = parseOnboarding(await request.formData());
  if (!result.ok) {
    return { errors: result.errors, values: result.values };
  }

  const existing = await getProfile(session.shop);
  await saveProfile(session.shop, result.data);

  // On first setup, pull the store's products and run the health check
  // straight away so the merchant lands on real results.
  if (!existing) {
    await syncStore(admin, session.shop);
    await runHealthCheck(session.shop);
    return redirect("/app/health");
  }
  return redirect("/app");
};

export default function Onboarding() {
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const saving = navigation.state === "submitting";

  const values = actionData?.values ?? loaderData.values;
  const errors = actionData?.errors ?? {};

  return (
    <s-page heading={loaderData.isFirstTime ? "Let's set up Tredex Growth" : "Your setup"}>
      <Form method="post">
        <s-section
          heading="Five quick questions"
          subheading="Your answers shape the ads, the health check and your weekly report. You can change them any time."
        >
          <s-stack direction="block" gap="base">
            <s-text-area
              name="sells"
              label="1. What do you sell?"
              placeholder="e.g. handmade leather bags and wallets"
              rows={2}
              value={values.sells}
              error={errors.sells}
              required
            />
            <s-text-area
              name="audience"
              label="2. Who usually buys from you?"
              placeholder="e.g. working women aged 25 to 40 who like simple, durable designs"
              rows={2}
              value={values.audience}
              error={errors.audience}
              required
            />
            <s-text-field
              name="countries"
              label="3. Which countries do you sell to?"
              details="Separate countries with commas."
              placeholder="e.g. United States, United Kingdom, Nigeria"
              value={values.countries}
              error={errors.countries}
              required
            />
            <s-stack direction="inline" gap="base">
              <s-number-field
                name="monthlyBudget"
                label="4. Monthly ad budget"
                details="The most we will ever spend on ads in a month. Use 0 to start with free channels only."
                min={0}
                step={1}
                value={values.monthlyBudget}
                error={errors.monthlyBudget}
                required
              />
              <s-select
                name="budgetCurrency"
                label="Currency"
                value={values.budgetCurrency}
                error={errors.budgetCurrency}
              >
                {CURRENCIES.map((c) => (
                  <s-option key={c} value={c}>
                    {c}
                  </s-option>
                ))}
              </s-select>
            </s-stack>
            <s-select
              name="goal"
              label="5. What is your main goal right now?"
              value={values.goal}
              error={errors.goal}
            >
              {GOALS.map((g) => (
                <s-option key={g.value} value={g.value}>
                  {g.label}
                </s-option>
              ))}
            </s-select>
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" {...(saving ? { loading: true } : {})}>
                {loaderData.isFirstTime ? "Save and check my store" : "Save changes"}
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>
      </Form>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
