import { describe, expect, it } from "vitest";
import { buildReport, checkProduct, gradeFor } from "../app/lib/health";
import { countWords, toProductFacts, type ProductFacts, type ProductNode } from "../app/lib/products";
import { normalizeCountries, parseOnboarding } from "../app/lib/onboarding";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

function facts(overrides: Partial<ProductFacts> = {}): ProductFacts {
  return {
    productId: "gid://shopify/Product/1",
    title: "Test product",
    handle: "test-product",
    status: "ACTIVE",
    productType: "Bag",
    categoryName: "Handbags",
    vendor: "Tredex",
    descriptionWords: 80,
    imageCount: 4,
    imagesMissingAlt: 0,
    minPrice: 50,
    maxPrice: 50,
    currency: "USD",
    zeroPriceVariants: 0,
    compareAtNotHigher: 0,
    totalInventory: 10,
    tracksInventory: true,
    seoTitle: "Test product",
    seoDescription: "A test product",
    onlineStoreUrl: null,
    imageUrl: null,
    summary: null,
    bestDiscountPct: null,
    ...overrides,
  };
}

describe("countWords", () => {
  it("strips tags and entities", () => {
    expect(countWords("<p><strong>Hello</strong>&nbsp;world</p><ul><li>one</li></ul>")).toBe(3);
  });
  it("handles empty input", () => {
    expect(countWords(null)).toBe(0);
    expect(countWords("<p> </p>")).toBe(0);
  });
});

describe("toProductFacts", () => {
  const node: ProductNode = {
    id: "gid://shopify/Product/9",
    title: "Blanket",
    handle: "blanket",
    status: "ACTIVE",
    descriptionHtml: `<p>${words(30)}</p>`,
    productType: " ",
    vendor: "Acme",
    totalInventory: 0,
    tracksInventory: true,
    onlineStoreUrl: null,
    category: null,
    seo: { title: "", description: null },
    mediaCount: { count: 2 },
    media: {
      nodes: [
        { alt: "Front", mediaContentType: "IMAGE" },
        { alt: "", mediaContentType: "IMAGE" },
      ],
    },
    priceRangeV2: {
      minVariantPrice: { amount: "0.0", currencyCode: "USD" },
      maxVariantPrice: { amount: "189.0", currencyCode: "USD" },
    },
    variants: {
      nodes: [
        { price: "189.00", compareAtPrice: "189.00" },
        { price: "0.00", compareAtPrice: null },
        { price: "54.99", compareAtPrice: "92.99" },
      ],
    },
  };

  it("maps the facts the health check needs", () => {
    const f = toProductFacts(node);
    expect(f.descriptionWords).toBe(30);
    expect(f.imageCount).toBe(2);
    expect(f.imagesMissingAlt).toBe(1);
    expect(f.zeroPriceVariants).toBe(1);
    expect(f.compareAtNotHigher).toBe(1); // equal compare-at is not a discount
    expect(f.productType).toBeNull();
    expect(f.seoTitle).toBeNull();
    expect(f.maxPrice).toBe(189);
  });
});

describe("checkProduct", () => {
  it("gives a clean product full marks", () => {
    const r = checkProduct(facts());
    expect(r.issues).toEqual([]);
    expect(r.score).toBe(100);
  });

  it("flags missing photos and thin descriptions as critical", () => {
    const r = checkProduct(facts({ imageCount: 0, descriptionWords: 5 }));
    expect(r.issues.map((i) => i.id)).toEqual(["no-images", "no-description"]);
    expect(r.score).toBe(40);
  });

  it("warns on few photos, short description, fake discount, stock and category", () => {
    const r = checkProduct(
      facts({
        imageCount: 2,
        descriptionWords: 40,
        compareAtNotHigher: 2,
        totalInventory: 0,
        categoryName: null,
        seoDescription: null,
      }),
    );
    expect(r.issues.map((i) => i.id)).toEqual([
      "few-images",
      "short-description",
      "compare-at-not-higher",
      "out-of-stock",
      "no-category",
      "missing-seo",
    ]);
    expect(r.score).toBe(100 - 12 * 5 - 4);
  });

  it("ignores stock for products that don't track inventory", () => {
    const r = checkProduct(facts({ tracksInventory: false, totalInventory: 0 }));
    expect(r.issues).toEqual([]);
  });

  it("never scores below zero", () => {
    const r = checkProduct(
      facts({ imageCount: 0, descriptionWords: 0, zeroPriceVariants: 3, categoryName: null, totalInventory: 0 }),
    );
    expect(r.score).toBe(0);
  });
});

describe("buildReport", () => {
  it("scores only active products and counts drafts", () => {
    const report = buildReport(
      [
        facts({ productId: "a" }),
        facts({ productId: "b", imageCount: 0 }),
        facts({ productId: "c", status: "DRAFT" }),
        facts({ productId: "d" }),
        facts({ productId: "e" }),
        facts({ productId: "f" }),
      ],
      { orders30d: 4 },
    );
    expect(report.activeProducts).toBe(5);
    expect(report.draftProducts).toBe(1);
    expect(report.score).toBe(Math.round((100 * 4 + 70) / 5));
    expect(report.products[0].productId).toBe("b"); // worst first
    expect(report.topFixes[0]).toMatchObject({ id: "no-images", count: 1 });
  });

  it("adds store issues for few products and no recent orders", () => {
    const report = buildReport([facts()], { orders30d: 0 });
    expect(report.storeIssues.map((i) => i.id)).toEqual(["few-products", "no-recent-orders"]);
    expect(report.score).toBe(95);
  });

  it("handles a store with no active products", () => {
    const report = buildReport([facts({ status: "DRAFT" })], { orders30d: 0 });
    expect(report.score).toBe(0);
    expect(report.grade).toBe("Needs work");
    expect(report.storeIssues[0].id).toBe("no-active-products");
  });

  it("ranks the most widespread severe issues first", () => {
    const report = buildReport(
      [
        facts({ productId: "1", categoryName: null }),
        facts({ productId: "2", categoryName: null }),
        facts({ productId: "3", categoryName: null }),
        facts({ productId: "4", imageCount: 0 }),
        facts({ productId: "5", seoTitle: null }),
      ],
      { orders30d: 1 },
    );
    expect(report.topFixes.map((f) => f.id)).toEqual(["no-category", "no-images", "missing-seo"]);
    expect(report.topFixes[0].summary).toBe("3 products have no product category");
  });

  it("grades scores", () => {
    expect(gradeFor(90)).toBe("Strong");
    expect(gradeFor(70)).toBe("Fair");
    expect(gradeFor(10)).toBe("Needs work");
  });
});

describe("onboarding", () => {
  const form = (values: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(values)) f.set(k, v);
    return f;
  };

  it("accepts valid answers and tidies them", () => {
    const result = parseOnboarding(
      form({
        sells: " Leather bags ",
        audience: "Working women 25-40",
        countries: "United States, nigeria;  Nigeria\nUnited Kingdom",
        monthlyBudget: "1,500",
        budgetCurrency: "NGN",
        goal: "first_sales",
      }),
    );
    expect(result).toEqual({
      ok: true,
      data: {
        sells: "Leather bags",
        audience: "Working women 25-40",
        countries: "United States, nigeria, United Kingdom",
        monthlyBudget: 1500,
        budgetCurrency: "NGN",
        goal: "first_sales",
      },
    });
  });

  it("allows a zero budget", () => {
    const result = parseOnboarding(
      form({ sells: "Bags", audience: "Women", countries: "Ghana", monthlyBudget: "0", goal: "more_sales" }),
    );
    expect(result.ok).toBe(true);
  });

  it("returns an error for each missing answer", () => {
    const result = parseOnboarding(form({ budgetCurrency: "XYZ", goal: "nope", monthlyBudget: "-5" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(
        ["audience", "budgetCurrency", "countries", "goal", "monthlyBudget", "sells"].sort(),
      );
    }
  });

  it("dedupes countries ignoring case", () => {
    expect(normalizeCountries("UK, uk, Kenya")).toBe("UK, Kenya");
  });
});
