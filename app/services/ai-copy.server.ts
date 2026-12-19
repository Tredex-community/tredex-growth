import {
  LIMITS,
  ruleBasedCopy,
  sanitizeCopy,
  type AdCopy,
  type CopyProduct,
} from "../lib/adcopy";

// Optional AI copywriter. Set ANTHROPIC_API_KEY (and optionally AI_MODEL) in
// the environment to turn it on; without a key the studio uses the rules in
// lib/adcopy.ts.

const DEFAULT_MODEL = "claude-sonnet-5-5";

export function aiCopyEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

interface Context {
  goal?: string | null;
  audience?: string | null;
  sells?: string | null;
}

export async function writeAdCopy(product: CopyProduct, context: Context): Promise<{
  variants: AdCopy[];
  source: "ai" | "rules";
}> {
  const rules = ruleBasedCopy(product, context.goal);
  if (!aiCopyEnabled()) return { variants: rules, source: "rules" };

  try {
    const variants = await callClaude(product, context, rules[0]);
    return variants.length > 0 ? { variants, source: "ai" } : { variants: rules, source: "rules" };
  } catch (error) {
    console.error("AI copy failed, using rules instead:", error);
    return { variants: rules, source: "rules" };
  }
}

async function callClaude(product: CopyProduct, context: Context, fallback: AdCopy): Promise<AdCopy[]> {
  const facts = {
    product_title: product.title,
    description: product.summary,
    price: fallback.priceLine,
    discount_badge: fallback.badge,
    store_sells: context.sells,
    target_buyers: context.audience,
    goal: context.goal,
  };

  const prompt = `Write 3 different ad copy variants for a social media image ad, using ONLY these facts:
${JSON.stringify(facts, null, 2)}

Rules:
- headline: max ${LIMITS.headline} characters. subline: max ${LIMITS.subline} characters. cta: max ${LIMITS.cta} characters (e.g. "Shop now").
- Do not invent features, claims, prices, discounts, reviews or guarantees that are not in the facts.
- Use discount_badge only if it is not null; otherwise set "badge" to null.
- Plain, confident language for the target buyers. No emoji, no hashtags.
Reply with JSON only: {"variants":[{"headline":"","subline":"","cta":"","badge":null}]}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY as string,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || DEFAULT_MODEL,
      max_tokens: 800,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Anthropic API ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }

  const body = (await response.json()) as { content?: { type: string; text?: string }[] };
  const text = body.content?.find((c) => c.type === "text")?.text ?? "";
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const parsed = JSON.parse(json) as { variants?: Partial<AdCopy>[] };

  return (parsed.variants ?? []).slice(0, 3).map((v) =>
    sanitizeCopy(
      {
        ...v,
        // Never let the model change the price, or add a discount that isn't real.
        priceLine: fallback.priceLine,
        badge: fallback.badge,
      },
      fallback,
    ),
  );
}
