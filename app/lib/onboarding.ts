// The five onboarding questions and their validation.

export const GOALS = [
  { value: "first_sales", label: "Get my first sales" },
  { value: "more_sales", label: "Get more sales" },
  { value: "new_customers", label: "Reach new customers" },
  { value: "repeat_customers", label: "Bring past buyers back" },
] as const;

export const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "NGN",
  "GHS",
  "KES",
  "ZAR",
  "INR",
  "AED",
] as const;

export type Goal = (typeof GOALS)[number]["value"];

export interface OnboardingInput {
  sells: string;
  audience: string;
  countries: string;
  monthlyBudget: number;
  budgetCurrency: string;
  goal: Goal;
}

export type OnboardingErrors = Partial<Record<keyof OnboardingInput, string>>;

export type OnboardingResult =
  | { ok: true; data: OnboardingInput }
  | { ok: false; errors: OnboardingErrors; values: Record<string, string> };

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeCountries(raw: string): string {
  return raw
    .split(/[,;\n]/)
    .map((c) => c.trim())
    .filter(Boolean)
    .filter((c, i, all) => all.findIndex((x) => x.toLowerCase() === c.toLowerCase()) === i)
    .join(", ");
}

export function parseOnboarding(form: FormData): OnboardingResult {
  const values = {
    sells: field(form, "sells"),
    audience: field(form, "audience"),
    countries: field(form, "countries"),
    monthlyBudget: field(form, "monthlyBudget"),
    budgetCurrency: field(form, "budgetCurrency") || "USD",
    goal: field(form, "goal"),
  };
  const errors: OnboardingErrors = {};

  if (values.sells.length < 3) {
    errors.sells = "Tell us briefly what you sell.";
  } else if (values.sells.length > 500) {
    errors.sells = "Keep this under 500 characters.";
  }

  if (values.audience.length < 3) {
    errors.audience = "Describe who usually buys from you.";
  } else if (values.audience.length > 500) {
    errors.audience = "Keep this under 500 characters.";
  }

  const countries = normalizeCountries(values.countries);
  if (!countries) {
    errors.countries = "List at least one country you sell to.";
  }

  const budget = Number(values.monthlyBudget.replace(/,/g, ""));
  if (!values.monthlyBudget || !Number.isFinite(budget) || budget < 0) {
    errors.monthlyBudget = "Enter a monthly budget, or 0 if you only want free channels for now.";
  }

  if (!(CURRENCIES as readonly string[]).includes(values.budgetCurrency)) {
    errors.budgetCurrency = "Pick a currency from the list.";
  }

  if (!GOALS.some((g) => g.value === values.goal)) {
    errors.goal = "Pick your main goal.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, values };
  }

  return {
    ok: true,
    data: {
      sells: values.sells,
      audience: values.audience,
      countries,
      monthlyBudget: Math.round(budget * 100) / 100,
      budgetCurrency: values.budgetCurrency,
      goal: values.goal as Goal,
    },
  };
}
