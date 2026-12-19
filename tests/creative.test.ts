import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  clip,
  discountBadge,
  firstSentence,
  priceLine,
  ruleBasedCopy,
  sanitizeCopy,
  shortTitle,
} from "../app/lib/adcopy";
import { contrastRatio, FORMATS, normalizeHex, paletteFor, readableOn } from "../app/lib/creative";
import { imageToDataUri, renderCreativePng } from "../app/services/creative-render.server";
import { summarize } from "../app/lib/products";

describe("ad copy rules", () => {
  it("shortens marketplace-style titles", () => {
    expect(shortTitle("VEISERZ 20 lb Weighted Blanket – Queen Size 60x80 Weighted Blanket for Adults")).toBe(
      "VEISERZ 20 lb Weighted Blanket",
    );
    expect(shortTitle("Gravity Original Weighted Blanket - Glass Bead, for Sleep")).toBe(
      "Gravity Original Weighted Blanket",
    );
  });

  it("clips at word boundaries", () => {
    expect(clip("one two three four five", 12)).toBe("one two…");
    expect(clip("short", 12)).toBe("short");
  });

  it("finds the first sentence", () => {
    expect(firstSentence("Like a calming hug at the end of the day. This 20 lb blanket…")).toBe(
      "Like a calming hug at the end of the day",
    );
    expect(firstSentence("Hi.")).toBeNull();
  });

  it("formats prices and discounts", () => {
    expect(priceLine({ minPrice: 54.99, maxPrice: 54.99, currency: "USD" })).toBe("$54.99");
    expect(priceLine({ minPrice: 189, maxPrice: 299, currency: "USD" })).toBe("From $189");
    expect(priceLine({ minPrice: 15000, maxPrice: 15000, currency: "NGN" })).toBe("₦15,000");
    expect(priceLine({ minPrice: 0, maxPrice: 0, currency: "USD" })).toBeNull();
    expect(discountBadge(41)).toBe("Save 41%");
    expect(discountBadge(3)).toBeNull();
  });

  it("builds up to three distinct variants from product data only", () => {
    const variants = ruleBasedCopy(
      {
        title: "VEISERZ 20 lb Weighted Blanket – Queen Size 60x80",
        summary: "Like a calming hug at the end of the day. This 20 lb weighted blanket spreads gentle pressure.",
        minPrice: 54.99,
        maxPrice: 54.99,
        currency: "USD",
        bestDiscountPct: 41,
      },
      "new_customers",
    );
    expect(variants).toHaveLength(3);
    expect(variants[0]).toMatchObject({ headline: "VEISERZ 20 lb Weighted Blanket", cta: "Discover more", badge: "Save 41%" });
    expect(variants[2].headline).toBe("Save 41% on VEISERZ 20 lb Weighted…");
    for (const v of variants) {
      expect(v.headline.length).toBeLessThanOrEqual(40);
      expect(v.subline.length).toBeLessThanOrEqual(90);
    }
  });

  it("works with no description and no discount", () => {
    const variants = ruleBasedCopy({ title: "Mug", summary: null, minPrice: 12, maxPrice: 12, currency: "GBP", bestDiscountPct: null });
    expect(variants.length).toBeGreaterThanOrEqual(1);
    expect(variants.every((v) => v.badge === null)).toBe(true);
  });

  it("sanitizes typed or AI copy", () => {
    const fallback = { headline: "A", subline: "B", cta: "Shop now", badge: "Save 10%", priceLine: "$5" };
    const out = sanitizeCopy({ headline: "x".repeat(80), subline: "  ", cta: "Buy", badge: null }, fallback);
    expect(out.headline.length).toBeLessThanOrEqual(40);
    expect(out.subline).toBe("B");
    expect(out.cta).toBe("Buy");
    expect(out.badge).toBeNull();
    expect(out.priceLine).toBe("$5");
  });

  it("summarizes HTML descriptions", () => {
    expect(summarize("<p><strong>The original.</strong></p><p>Glass beads &amp; breathable fabric.</p>")).toBe(
      "The original. Glass beads & breathable fabric.",
    );
  });
});

describe("colours", () => {
  it("normalizes hex colours", () => {
    expect(normalizeHex("1f3a5f")).toBe("#1F3A5F");
    expect(normalizeHex("#abc")).toBe("#AABBCC");
    expect(normalizeHex("red")).toBeNull();
  });

  it("keeps text readable on any brand colour", () => {
    for (const brand of ["#1F3A5F", "#FDE68A", "#0F766E", "#FFFFFF", "#000000"]) {
      expect(contrastRatio(brand, readableOn(brand))).toBeGreaterThanOrEqual(4.5);
      const p = paletteFor("bold", brand);
      expect(contrastRatio(p.background, p.text)).toBeGreaterThanOrEqual(4.5);
      const o = paletteFor("offer", brand);
      expect(contrastRatio(o.ctaBackground, o.ctaText)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("renderer", () => {
  it("renders every template and format at the right size", async () => {
    const photo = await sharp({
      create: { width: 900, height: 700, channels: 4, background: { r: 120, g: 140, b: 170, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const image = await imageToDataUri(photo);
    const copy = {
      headline: "VEISERZ 20 lb Weighted Blanket",
      subline: "Like a calming hug at the end of the day",
      cta: "Shop now",
      badge: "Save 41%",
      priceLine: "₦54,990",
    };

    for (const template of ["clean", "bold", "offer"] as const) {
      for (const format of ["square", "story", "landscape"] as const) {
        const png = await renderCreativePng({
          template,
          format,
          brandColor: "#1F3A5F",
          copy,
          productTitle: "VEISERZ Blanket",
          imageDataUri: template === "offer" && format === "story" ? null : image,
        });
        const meta = await sharp(png).metadata();
        expect([meta.width, meta.height]).toEqual([FORMATS[format].width, FORMATS[format].height]);
        if (process.env.RENDER_OUT) {
          await writeFile(`${process.env.RENDER_OUT}/${template}-${format}.png`, png);
        }
      }
    }
  }, 60_000);
});
