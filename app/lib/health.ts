// Store health check: scores how ready a store's products are to sell.
// Pure functions only, so the rules can be unit tested and reused by the
// creative studio and ads autopilot later.

import type { ProductFacts } from "./products";

export type Severity = "critical" | "warning" | "info";

export interface Issue {
  id: string;
  severity: Severity;
  message: string;
  fix: string;
}

export interface ProductResult {
  productId: string;
  title: string;
  handle: string;
  score: number;
  issues: Issue[];
}

export interface StoreFacts {
  orders30d: number;
}

export interface TopFix {
  id: string;
  severity: Severity;
  count: number;
  summary: string;
  fix: string;
}

export interface HealthReportData {
  score: number;
  grade: "Strong" | "Fair" | "Needs work";
  activeProducts: number;
  draftProducts: number;
  storeIssues: Issue[];
  topFixes: TopFix[];
  products: ProductResult[];
}

export const PENALTY: Record<Severity, number> = {
  critical: 30,
  warning: 12,
  info: 4,
};

const STORE_PENALTY: Record<Severity, number> = {
  critical: 15,
  warning: 5,
  info: 0,
};

export const MIN_IMAGES = 3;
export const MIN_WORDS = 25;
export const GOOD_WORDS = 60;
export const MIN_ACTIVE_PRODUCTS = 5;

// Wording used when the same issue is grouped across many products.
const GROUP_SUMMARY: Record<string, (n: number) => string> = {
  "no-images": (n) => `${n} ${plural(n, "product has", "products have")} no photos`,
  "few-images": (n) =>
    `${n} ${plural(n, "product has", "products have")} fewer than ${MIN_IMAGES} photos`,
  "missing-alt": (n) =>
    `${n} ${plural(n, "product has", "products have")} photos without alt text`,
  "no-description": (n) =>
    `${n} ${plural(n, "product has", "products have")} almost no description`,
  "short-description": (n) =>
    `${n} ${plural(n, "product has", "products have")} a short description`,
  "zero-price": (n) =>
    `${n} ${plural(n, "product has", "products have")} a variant priced at 0`,
  "compare-at-not-higher": (n) =>
    `${n} ${plural(n, "product shows", "products show")} a compare-at price that is not a real discount`,
  "out-of-stock": (n) => `${n} ${plural(n, "product is", "products are")} out of stock`,
  "no-category": (n) =>
    `${n} ${plural(n, "product has", "products have")} no product category`,
  "missing-seo": (n) =>
    `${n} ${plural(n, "product is", "products are")} missing a search title or description`,
};

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

export function checkProduct(p: ProductFacts): ProductResult {
  const issues: Issue[] = [];

  if (p.imageCount === 0) {
    issues.push({
      id: "no-images",
      severity: "critical",
      message: "No product photos.",
      fix: `Add at least ${MIN_IMAGES} clear photos: the product alone, in use, and a close-up.`,
    });
  } else if (p.imageCount < MIN_IMAGES) {
    issues.push({
      id: "few-images",
      severity: "warning",
      message: `Only ${p.imageCount} ${plural(p.imageCount, "photo", "photos")}.`,
      fix: `Add photos until there are at least ${MIN_IMAGES}. Buyers and ad platforms favour products with several angles.`,
    });
  }

  if (p.imagesMissingAlt > 0) {
    issues.push({
      id: "missing-alt",
      severity: "info",
      message: `${p.imagesMissingAlt} ${plural(p.imagesMissingAlt, "photo has", "photos have")} no alt text.`,
      fix: "Describe each photo in its alt text. It helps search, accessibility and AI shopping channels.",
    });
  }

  if (p.descriptionWords < MIN_WORDS) {
    issues.push({
      id: "no-description",
      severity: "critical",
      message: `Description has only ${p.descriptionWords} ${plural(p.descriptionWords, "word", "words")}.`,
      fix: "Write what it is, who it's for, the key benefits, size or materials, and how to use it.",
    });
  } else if (p.descriptionWords < GOOD_WORDS) {
    issues.push({
      id: "short-description",
      severity: "warning",
      message: `Description is short (${p.descriptionWords} words).`,
      fix: `Expand it to at least ${GOOD_WORDS} words with benefits, specs and care or usage details.`,
    });
  }

  if (p.zeroPriceVariants > 0) {
    issues.push({
      id: "zero-price",
      severity: "critical",
      message: `${p.zeroPriceVariants} ${plural(p.zeroPriceVariants, "variant is", "variants are")} priced at 0.`,
      fix: "Set a real price on every variant, or remove variants you don't sell.",
    });
  }

  if (p.compareAtNotHigher > 0) {
    issues.push({
      id: "compare-at-not-higher",
      severity: "warning",
      message: `${p.compareAtNotHigher} ${plural(p.compareAtNotHigher, "variant has", "variants have")} a compare-at price that is not above the price.`,
      fix: "Remove the compare-at price, or set it above the selling price if the item is really on sale.",
    });
  }

  if (p.tracksInventory && p.totalInventory !== null && p.totalInventory <= 0) {
    issues.push({
      id: "out-of-stock",
      severity: "warning",
      message: "Out of stock.",
      fix: "Restock it, or hide it from sales channels so ad spend isn't wasted on it.",
    });
  }

  if (!p.categoryName) {
    issues.push({
      id: "no-category",
      severity: "warning",
      message: "No product category set.",
      fix: "Pick a product category so Shopify, Google and AI shopping channels can classify it.",
    });
  }

  if (!p.seoTitle || !p.seoDescription) {
    issues.push({
      id: "missing-seo",
      severity: "info",
      message: "Search title or description is missing.",
      fix: "Add a search title (under 70 characters) and description (under 160) that name the product and its main benefit.",
    });
  }

  const penalty = issues.reduce((sum, i) => sum + PENALTY[i.severity], 0);
  return {
    productId: p.productId,
    title: p.title,
    handle: p.handle,
    score: Math.max(0, 100 - penalty),
    issues,
  };
}

export function gradeFor(score: number): HealthReportData["grade"] {
  if (score >= 85) return "Strong";
  if (score >= 65) return "Fair";
  return "Needs work";
}

const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 3,
  warning: 2,
  info: 1,
};

export function buildReport(
  products: ProductFacts[],
  store: StoreFacts,
): HealthReportData {
  const active = products.filter((p) => p.status === "ACTIVE");
  const draftProducts = products.filter((p) => p.status === "DRAFT").length;
  const results = active.map(checkProduct);

  const storeIssues: Issue[] = [];
  if (active.length === 0) {
    storeIssues.push({
      id: "no-active-products",
      severity: "critical",
      message: "The store has no active products.",
      fix: "Publish at least one product before running ads or listing on sales channels.",
    });
  } else if (active.length < MIN_ACTIVE_PRODUCTS) {
    storeIssues.push({
      id: "few-products",
      severity: "warning",
      message: `Only ${active.length} active ${plural(active.length, "product", "products")}.`,
      fix: `Stores with at least ${MIN_ACTIVE_PRODUCTS} products give buyers and ad platforms more to work with.`,
    });
  }

  const outOfStock = results.filter((r) =>
    r.issues.some((i) => i.id === "out-of-stock"),
  ).length;
  if (active.length > 0 && outOfStock / active.length > 0.3) {
    storeIssues.push({
      id: "many-out-of-stock",
      severity: "warning",
      message: `${Math.round((outOfStock / active.length) * 100)}% of active products are out of stock.`,
      fix: "Restock or hide sold-out products before spending on ads.",
    });
  }

  if (store.orders30d === 0) {
    storeIssues.push({
      id: "no-recent-orders",
      severity: "info",
      message: "No orders in the last 30 days.",
      fix: "Fix the issues above first, then turn on free sales channels and a small test ad budget.",
    });
  }

  const average =
    results.length === 0
      ? 0
      : results.reduce((sum, r) => sum + r.score, 0) / results.length;
  const storePenalty = storeIssues.reduce(
    (sum, i) => sum + STORE_PENALTY[i.severity],
    0,
  );
  const score = Math.max(0, Math.round(average - storePenalty));

  // Group the same issue across products so the merchant sees the biggest
  // wins first.
  const grouped = new Map<string, { issue: Issue; count: number }>();
  for (const r of results) {
    for (const issue of r.issues) {
      const entry = grouped.get(issue.id);
      if (entry) entry.count += 1;
      else grouped.set(issue.id, { issue, count: 1 });
    }
  }
  const topFixes: TopFix[] = [...grouped.values()]
    .sort(
      (a, b) =>
        SEVERITY_WEIGHT[b.issue.severity] * b.count -
          SEVERITY_WEIGHT[a.issue.severity] * a.count ||
        SEVERITY_WEIGHT[b.issue.severity] - SEVERITY_WEIGHT[a.issue.severity],
    )
    .slice(0, 5)
    .map(({ issue, count }) => ({
      id: issue.id,
      severity: issue.severity,
      count,
      summary: GROUP_SUMMARY[issue.id]?.(count) ?? issue.message,
      fix: issue.fix,
    }));

  return {
    score,
    grade: gradeFor(score),
    activeProducts: active.length,
    draftProducts,
    storeIssues,
    topFixes,
    products: results.sort((a, b) => a.score - b.score),
  };
}
