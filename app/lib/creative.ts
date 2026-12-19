// Ad formats, templates and colours for the creative studio.

export const FORMATS = {
  square: { width: 1080, height: 1080, label: "Square 1:1 (feed)" },
  story: { width: 1080, height: 1920, label: "Story 9:16 (Reels, Stories, TikTok)" },
  landscape: { width: 1200, height: 628, label: "Landscape 1.91:1 (links, Google)" },
} as const;

export type FormatId = keyof typeof FORMATS;
export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];

export const TEMPLATES = {
  clean: { label: "Clean", description: "Light background, product first" },
  bold: { label: "Bold", description: "Your brand colour, big headline" },
  offer: { label: "Offer", description: "Dark background, price or discount up front" },
} as const;

export type TemplateId = keyof typeof TEMPLATES;
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

export const BRAND_SWATCHES = [
  "#1F3A5F", // navy
  "#0F766E", // teal
  "#B45309", // amber
  "#9D174D", // berry
  "#166534", // green
  "#111827", // near black
] as const;

export const DEFAULT_BRAND = BRAND_SWATCHES[0];

export function isTemplate(value: unknown): value is TemplateId {
  return typeof value === "string" && value in TEMPLATES;
}

export function isFormat(value: unknown): value is FormatId {
  return typeof value === "string" && value in FORMATS;
}

export function normalizeHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().replace(/^#?/, "#");
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    return ("#" + [...v.slice(1)].map((c) => c + c).join("")).toUpperCase();
  }
  return null;
}

// Relative luminance (WCAG) of a #RRGGBB colour.
export function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text colour that stays readable on a given background.
export function readableOn(background: string): string {
  return contrastRatio(background, "#FFFFFF") >= contrastRatio(background, "#111111")
    ? "#FFFFFF"
    : "#111111";
}

export interface Palette {
  background: string;
  text: string;
  muted: string;
  ctaBackground: string;
  ctaText: string;
  badgeBackground: string;
  badgeText: string;
  imageBackground: string;
}

export function paletteFor(template: TemplateId, brand: string): Palette {
  const onBrand = readableOn(brand);
  if (template === "bold") {
    return {
      background: brand,
      text: onBrand,
      muted: onBrand === "#FFFFFF" ? "#E5E7EB" : "#374151",
      ctaBackground: onBrand,
      ctaText: brand,
      // The badge sits on the white photo card, so it uses the brand colour.
      badgeBackground: brand,
      badgeText: onBrand,
      imageBackground: "#FFFFFF",
    };
  }
  if (template === "offer") {
    return {
      background: "#111111",
      text: "#FFFFFF",
      muted: "#D1D5DB",
      ctaBackground: brand,
      ctaText: onBrand,
      badgeBackground: brand,
      badgeText: onBrand,
      imageBackground: "#FFFFFF",
    };
  }
  return {
    background: "#F6F5F2",
    text: "#111111",
    muted: "#4B5563",
    ctaBackground: brand,
    ctaText: onBrand,
    badgeBackground: brand,
    badgeText: onBrand,
    imageBackground: "#FFFFFF",
  };
}
