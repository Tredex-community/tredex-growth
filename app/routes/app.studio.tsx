import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { ruleBasedCopy, sanitizeCopy } from "../lib/adcopy";
import {
  BRAND_SWATCHES,
  DEFAULT_BRAND,
  FORMATS,
  TEMPLATES,
  TEMPLATE_IDS,
  isTemplate,
  normalizeHex,
  type FormatId,
} from "../lib/creative";
import { getProfile } from "../services/profile.server";
import { aiCopyEnabled, writeAdCopy } from "../services/ai-copy.server";
import {
  deleteCreative,
  getCreativeSpec,
  listCreatives,
  listStudioProducts,
  renderDesign,
  saveCreative,
  type DesignSpec,
} from "../services/creatives.server";

const SWATCH_NAMES = ["Navy", "Teal", "Amber", "Berry", "Green", "Black"];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const profile = await getProfile(shop);
  if (!profile) throw redirect("/app/onboarding");

  const url = new URL(request.url);
  const products = await listStudioProducts(shop);
  const selected = products.find((p) => p.productId === url.searchParams.get("productId")) ?? null;
  const variantIndex = Math.max(0, Number(url.searchParams.get("variant")) || 0);

  const copy = selected
    ? await writeAdCopy(selected, { goal: profile.goal, audience: profile.audience, sells: profile.sells })
    : null;

  const creatives = await listCreatives(shop);

  return {
    aiEnabled: aiCopyEnabled(),
    products: products.map((p) => ({ productId: p.productId, title: p.title, hasImage: !!p.imageUrl })),
    selected: selected ? { productId: selected.productId, title: selected.title, hasImage: !!selected.imageUrl } : null,
    variants: copy?.variants ?? [],
    copySource: copy?.source ?? null,
    variantIndex: copy ? Math.min(variantIndex, copy.variants.length - 1) : 0,
    creatives: creatives.map((c) => ({
      id: c.id,
      productTitle: c.productTitle,
      template: c.template,
      headline: c.headline,
      createdAt: c.createdAt.toISOString(),
    })),
  };
};

function str(form: FormData, name: string) {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
}

async function specFromForm(shop: string, form: FormData): Promise<DesignSpec | null> {
  const products = await listStudioProducts(shop);
  const product = products.find((p) => p.productId === str(form, "productId"));
  if (!product) return null;
  const fallback = ruleBasedCopy(product)[0];
  const template = str(form, "template");
  const brandColor =
    normalizeHex(str(form, "customColor")) ?? normalizeHex(str(form, "brandColor")) ?? DEFAULT_BRAND;
  return {
    productId: product.productId,
    productTitle: product.title,
    imageUrl: product.imageUrl,
    template: isTemplate(template) ? template : "clean",
    brandColor,
    copy: sanitizeCopy(
      {
        headline: str(form, "headline"),
        subline: str(form, "subline"),
        cta: str(form, "cta"),
        // Badge and price always come from the product's real data.
        badge: str(form, "showBadge") === "no" ? null : fallback.badge,
        priceLine: fallback.priceLine,
      },
      fallback,
    ),
  };
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = str(form, "intent");

  if (intent === "preview" || intent === "save") {
    const spec = await specFromForm(shop, form);
    if (!spec) return { intent, error: "Pick a product first." } as const;
    if (intent === "save") {
      const saved = await saveCreative(shop, spec);
      const rendered = await renderDesign(spec);
      return { intent, id: saved.id, spec, ...rendered } as const;
    }
    return { intent, spec, ...(await renderDesign(spec)) } as const;
  }

  if (intent === "download") {
    const id = str(form, "id");
    const spec = await getCreativeSpec(shop, id);
    if (!spec) return { intent, error: "That design no longer exists." } as const;
    return { intent, id, spec, ...(await renderDesign(spec)) } as const;
  }

  if (intent === "delete") {
    await deleteCreative(shop, str(form, "id"));
    return { intent } as const;
  }

  return { intent, error: "Unknown action." } as const;
};

function fileName(title: string, format: string) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${slug || "ad"}-${format}.jpg`;
}

function Previews({ images, title }: { images: Partial<Record<FormatId, string>>; title: string }) {
  return (
    <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
      {(Object.keys(FORMATS) as FormatId[]).map((format) =>
        images[format] ? (
          <s-stack key={format} direction="block" gap="small-200">
            <img
              src={images[format]}
              alt={`${FORMATS[format].label} ad preview`}
              style={{ width: "100%", height: "auto", borderRadius: 8, border: "1px solid #e3e3e3" }}
            />
            <s-text color="subdued">{FORMATS[format].label}</s-text>
            <a href={images[format]} download={fileName(title, format)}>
              Download JPG
            </a>
          </s-stack>
        ) : null,
      )}
    </s-grid>
  );
}

export default function Studio() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const variant = data.variants[data.variantIndex];

  return (
    <s-page heading="Creative studio">
      <s-section heading="1. Pick a product">
        {data.products.length === 0 ? (
          <s-paragraph>No active products yet. Sync your store from the home page first.</s-paragraph>
        ) : (
          <Form method="get">
            <s-stack direction="block" gap="base">
              <s-select name="productId" label="Product" value={data.selected?.productId ?? data.products[0].productId}>
                {data.products.map((p) => (
                  <s-option key={p.productId} value={p.productId}>
                    {p.hasImage ? p.title : `${p.title} (no photo)`}
                  </s-option>
                ))}
              </s-select>
              <s-stack direction="inline" gap="base">
                <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                  Write ad copy
                </s-button>
              </s-stack>
            </s-stack>
          </Form>
        )}
      </s-section>

      {data.selected && variant ? (
        <>
          <s-section heading="2. Choose a message">
            <s-stack direction="block" gap="base">
              <s-text color="subdued">
                {data.copySource === "ai"
                  ? "Written by AI from your product details."
                  : "Written from your product details."}{" "}
                Pick one, then edit it below.
              </s-text>
              {data.variants.map((v, i) => (
                <s-box
                  key={`${v.headline}-${i}`}
                  padding="base"
                  borderWidth="base"
                  borderRadius="base"
                  background={i === data.variantIndex ? "subdued" : "base"}
                >
                  <s-stack direction="block" gap="small-200">
                    <s-text type="strong">{v.headline}</s-text>
                    <s-text>{v.subline}</s-text>
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                      {v.badge ? <s-badge tone="success">{v.badge}</s-badge> : null}
                      {i === data.variantIndex ? (
                        <s-badge>Selected</s-badge>
                      ) : (
                        <s-link
                          href={`/app/studio?productId=${encodeURIComponent(data.selected!.productId)}&variant=${i}`}
                        >
                          Use this one
                        </s-link>
                      )}
                    </s-stack>
                  </s-stack>
                </s-box>
              ))}
            </s-stack>
          </s-section>

          <s-section heading="3. Design your ad">
            <Form method="post" key={`${data.selected.productId}-${data.variantIndex}`}>
              <input type="hidden" name="intent" value="preview" />
              <input type="hidden" name="productId" value={data.selected.productId} />
              <s-stack direction="block" gap="base">
                <s-text-field name="headline" label="Headline" value={variant.headline} maxLength={40} />
                <s-text-field name="subline" label="Supporting line" value={variant.subline} maxLength={90} />
                <s-text-field name="cta" label="Button text" value={variant.cta} maxLength={18} />
                {variant.badge ? (
                  <s-select name="showBadge" label={`Show the "${variant.badge}" badge?`} value="yes">
                    <s-option value="yes">Yes</s-option>
                    <s-option value="no">No</s-option>
                  </s-select>
                ) : null}
                <s-select name="template" label="Style" value="clean">
                  {TEMPLATE_IDS.map((t) => (
                    <s-option key={t} value={t}>
                      {`${TEMPLATES[t].label}: ${TEMPLATES[t].description}`}
                    </s-option>
                  ))}
                </s-select>
                <s-select name="brandColor" label="Brand colour" value={DEFAULT_BRAND}>
                  {BRAND_SWATCHES.map((hex, i) => (
                    <s-option key={hex} value={hex}>
                      {`${SWATCH_NAMES[i]} (${hex})`}
                    </s-option>
                  ))}
                </s-select>
                <s-text-field
                  name="customColor"
                  label="Or your own brand colour"
                  placeholder="#1F3A5F"
                  details="Optional. A hex code overrides the colour above."
                />
                {!data.selected.hasImage ? (
                  <s-banner tone="warning" heading="This product has no photo">
                    The ad will show its initials instead. Add a photo in Shopify for a stronger ad.
                  </s-banner>
                ) : null}
                <s-stack direction="inline" gap="base">
                  <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                    Preview ads
                  </s-button>
                </s-stack>
              </s-stack>
            </Form>
          </s-section>
        </>
      ) : null}

      {result && "error" in result && result.error ? (
        <s-section>
          <s-banner tone="critical">{result.error}</s-banner>
        </s-section>
      ) : null}

      {result && "images" in result && result.images ? (
        <s-section
          heading={
            result.intent === "save"
              ? "Saved. Your ads are ready"
              : result.intent === "download"
                ? `Ads for ${result.spec.productTitle}`
                : "Preview"
          }
        >
          <s-stack direction="block" gap="base">
            {!result.photoFound ? (
              <s-banner tone="warning">
                We couldn&apos;t load the product photo, so the ad shows its initials instead.
              </s-banner>
            ) : null}
            <Previews images={result.images} title={result.spec.productTitle} />
            {result.intent === "preview" ? (
              <Form method="post">
                <input type="hidden" name="intent" value="save" />
                <input type="hidden" name="productId" value={result.spec.productId} />
                <input type="hidden" name="template" value={result.spec.template} />
                <input type="hidden" name="brandColor" value={result.spec.brandColor} />
                <input type="hidden" name="headline" value={result.spec.copy.headline} />
                <input type="hidden" name="subline" value={result.spec.copy.subline} />
                <input type="hidden" name="cta" value={result.spec.copy.cta} />
                <input type="hidden" name="showBadge" value={result.spec.copy.badge ? "yes" : "no"} />
                <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
                  Save this design
                </s-button>
              </Form>
            ) : null}
          </s-stack>
        </s-section>
      ) : null}

      <s-section heading="Saved designs">
        {data.creatives.length === 0 ? (
          <s-paragraph>Designs you save appear here, ready to download in every size.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {data.creatives.map((c) => (
              <s-box key={c.id} padding="base" borderWidth="base" borderRadius="base">
                <s-stack direction="inline" gap="base" alignItems="center" justifyContent="space-between">
                  <s-stack direction="block" gap="small-300">
                    <s-text type="strong">{c.headline}</s-text>
                    <s-text color="subdued">
                      {c.productTitle} · {TEMPLATES[c.template as keyof typeof TEMPLATES]?.label ?? c.template} ·{" "}
                      {new Date(c.createdAt).toLocaleDateString()}
                    </s-text>
                  </s-stack>
                  <s-stack direction="inline" gap="small-200">
                    <Form method="post">
                      <input type="hidden" name="intent" value="download" />
                      <input type="hidden" name="id" value={c.id} />
                      <s-button type="submit">Get images</s-button>
                    </Form>
                    <Form method="post">
                      <input type="hidden" name="intent" value="delete" />
                      <input type="hidden" name="id" value={c.id} />
                      <s-button type="submit" tone="critical" variant="tertiary">
                        Delete
                      </s-button>
                    </Form>
                  </s-stack>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>

      <s-section slot="aside" heading="About the studio">
        <s-stack direction="block" gap="small-200">
          <s-paragraph>
            Each design is made in three sizes: square for feeds, 9:16 for Stories, Reels and TikTok, and
            landscape for links and Google.
          </s-paragraph>
          <s-paragraph>
            Prices and discount badges always come from your real product data.
          </s-paragraph>
          <s-text color="subdued">
            AI copywriting: {data.aiEnabled ? "on" : "off (add an ANTHROPIC_API_KEY to turn it on)"}
          </s-text>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
