// Turns a product from the Shopify Admin GraphQL API into the flat facts
// that the store health check scores. Kept free of server imports so it can
// be unit tested.

export interface ProductNode {
  id: string;
  title: string;
  handle: string;
  status: string;
  descriptionHtml: string | null;
  productType: string | null;
  vendor: string | null;
  totalInventory: number | null;
  tracksInventory: boolean;
  onlineStoreUrl: string | null;
  category: { name: string } | null;
  featuredMedia?: { preview: { image: { url: string } | null } | null } | null;
  seo: { title: string | null; description: string | null } | null;
  mediaCount: { count: number } | null;
  media: { nodes: { alt: string | null; mediaContentType: string }[] };
  priceRangeV2: {
    minVariantPrice: { amount: string; currencyCode: string };
    maxVariantPrice: { amount: string; currencyCode: string };
  };
  variants: { nodes: { price: string; compareAtPrice: string | null }[] };
}

export interface ProductFacts {
  productId: string;
  title: string;
  handle: string;
  status: string;
  productType: string | null;
  categoryName: string | null;
  vendor: string | null;
  descriptionWords: number;
  imageCount: number;
  imagesMissingAlt: number;
  minPrice: number;
  maxPrice: number;
  currency: string;
  zeroPriceVariants: number;
  compareAtNotHigher: number;
  totalInventory: number | null;
  tracksInventory: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  onlineStoreUrl: string | null;
  imageUrl: string | null;
  summary: string | null;
  bestDiscountPct: number | null;
}

export function countWords(html: string | null | undefined): number {
  if (!html) return 0;
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .trim();
  if (!text) return 0;
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function plainText(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|h[1-6]|li|div)>/gi, ". ")
    .replace(/<br\s*\/?>/gi, ". ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/(\.\s*){2,}/g, ". ")
    .replace(/\s+\./g, ".")
    .replace(/^[.\s]+/, "")
    .trim();
}

// First ~280 characters of the description, cut at a word boundary.
export function summarize(html: string | null | undefined, max = 280): string | null {
  const text = plainText(html);
  if (!text) return null;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[.,;:]$/, "") + "…";
}

function toNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function blankToNull(value: string | null | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

export function toProductFacts(node: ProductNode): ProductFacts {
  const images = node.media.nodes.filter((m) => m.mediaContentType === "IMAGE");
  const imageCount = node.mediaCount?.count ?? node.media.nodes.length;

  let zeroPriceVariants = 0;
  let compareAtNotHigher = 0;
  let bestDiscountPct: number | null = null;
  for (const variant of node.variants.nodes) {
    const price = toNumber(variant.price) ?? 0;
    const compareAt = toNumber(variant.compareAtPrice);
    if (price <= 0) zeroPriceVariants += 1;
    // A compare-at price only shows a discount when it is above the price.
    if (compareAt !== null && compareAt > 0 && compareAt <= price) {
      compareAtNotHigher += 1;
    }
    if (compareAt !== null && price > 0 && compareAt > price) {
      const pct = Math.round(((compareAt - price) / compareAt) * 100);
      if (pct > 0 && (bestDiscountPct === null || pct > bestDiscountPct)) {
        bestDiscountPct = pct;
      }
    }
  }

  return {
    productId: node.id,
    title: node.title,
    handle: node.handle,
    status: node.status,
    productType: blankToNull(node.productType),
    categoryName: blankToNull(node.category?.name),
    vendor: blankToNull(node.vendor),
    descriptionWords: countWords(node.descriptionHtml),
    imageCount,
    imagesMissingAlt: images.filter((m) => !blankToNull(m.alt)).length,
    minPrice: toNumber(node.priceRangeV2.minVariantPrice.amount) ?? 0,
    maxPrice: toNumber(node.priceRangeV2.maxVariantPrice.amount) ?? 0,
    currency: node.priceRangeV2.minVariantPrice.currencyCode,
    zeroPriceVariants,
    compareAtNotHigher,
    totalInventory: node.totalInventory,
    tracksInventory: node.tracksInventory,
    seoTitle: blankToNull(node.seo?.title),
    seoDescription: blankToNull(node.seo?.description),
    onlineStoreUrl: node.onlineStoreUrl,
    imageUrl: node.featuredMedia?.preview?.image?.url ?? null,
    summary: summarize(node.descriptionHtml),
    bestDiscountPct,
  };
}
