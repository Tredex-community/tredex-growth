// Ad copy for the creative studio. These rules always work with no AI key;
// the AI writer (services/ai-copy.server.ts) is used on top when configured.

export interface AdCopy {
  headline: string;
  subline: string;
  cta: string;
  badge: string | null;
  priceLine: string | null;
}

export interface CopyProduct {
  title: string;
  summary: string | null;
  minPrice: number;
  maxPrice: number;
  currency: string;
  bestDiscountPct: number | null;
}

export const LIMITS = { headline: 40, subline: 90, cta: 18, badge: 14 } as const;

const CTA_BY_GOAL: Record<string, string> = {
  first_sales: "Shop now",
  more_sales: "Shop now",
  new_customers: "Discover more",
  repeat_customers: "Order again",
};

export function ctaForGoal(goal: string | null | undefined): string {
  return (goal && CTA_BY_GOAL[goal]) || "Shop now";
}

// Cuts text to a limit at a word boundary, without a trailing comma or dash.
export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:–—-]+$/, "") + "…";
}

// Product titles are often long marketplace titles ("Brand X – 20 lb Blanket
// for Adults, Queen"). Keep the part before the first separator.
export function shortTitle(title: string, max: number = LIMITS.headline): string {
  const first = title.split(/\s[–—|-]\s|,|\(/)[0]?.trim() || title.trim();
  return clip(first, max);
}

export function firstSentence(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.replace(/…$/, "").match(/^(.+?[.!?])(\s|$)/);
  const sentence = (match ? match[1] : text).trim().replace(/[.]$/, "");
  return sentence.length >= 8 ? sentence : null;
}

export function formatPrice(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    })
      .format(amount)
      .replace(/\u00a0/g, " ");
  } catch {
    return `${amount} ${currency}`;
  }
}

export function priceLine(p: Pick<CopyProduct, "minPrice" | "maxPrice" | "currency">): string | null {
  if (!(p.minPrice > 0)) return null;
  const price = formatPrice(p.minPrice, p.currency);
  return p.maxPrice > p.minPrice ? `From ${price}` : price;
}

export function discountBadge(pct: number | null): string | null {
  return pct && pct >= 5 ? `Save ${pct}%` : null;
}

// Three honest variants built only from the product's own data.
export function ruleBasedCopy(product: CopyProduct, goal?: string | null): AdCopy[] {
  const name = shortTitle(product.title);
  const benefit = firstSentence(product.summary);
  const cta = ctaForGoal(goal);
  const badge = discountBadge(product.bestDiscountPct);
  const price = priceLine(product);

  const variants: AdCopy[] = [
    {
      headline: name,
      subline: clip(benefit ?? product.summary ?? name, LIMITS.subline),
      cta,
      badge,
      priceLine: price,
    },
  ];

  if (benefit) {
    variants.push({
      headline: clip(benefit, LIMITS.headline),
      subline: clip(name, LIMITS.subline),
      cta,
      badge,
      priceLine: price,
    });
  }

  if (badge) {
    variants.push({
      headline: clip(`${badge} on ${name}`, LIMITS.headline),
      subline: clip(benefit ?? "While stock lasts", LIMITS.subline),
      cta,
      badge,
      priceLine: price,
    });
  } else if (price) {
    variants.push({
      headline: name,
      subline: clip(`${benefit ?? "Order today"}. ${price}`, LIMITS.subline),
      cta,
      badge: null,
      priceLine: price,
    });
  }

  return dedupe(variants);
}

function dedupe(list: AdCopy[]): AdCopy[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const key = `${c.headline}|${c.subline}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Makes any copy (typed by the merchant or written by AI) safe to render.
export function sanitizeCopy(input: Partial<AdCopy>, fallback: AdCopy): AdCopy {
  const text = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? clip(v, max) : null;
  return {
    headline: text(input.headline, LIMITS.headline) ?? fallback.headline,
    subline: text(input.subline, LIMITS.subline) ?? fallback.subline,
    cta: text(input.cta, LIMITS.cta) ?? fallback.cta,
    badge: input.badge === null ? null : (text(input.badge, LIMITS.badge) ?? fallback.badge),
    priceLine: input.priceLine === null ? null : (text(input.priceLine, 24) ?? fallback.priceLine),
  };
}
