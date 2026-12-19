import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { CSSProperties, ReactNode } from "react";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import type { AdCopy } from "../lib/adcopy";
import { FORMATS, paletteFor, type FormatId, type TemplateId } from "../lib/creative";

const require = createRequire(import.meta.url);

type Font = { name: string; data: Buffer; weight: 400 | 700 | 800; style: "normal" };
let fontsPromise: Promise<Font[]> | null = null;

function loadFonts(): Promise<Font[]> {
  if (!fontsPromise) {
    // Each subset gets its own family name so the renderer falls back to
    // latin-ext for symbols such as ₦, ₵ and ₹.
    const files: [string, string, Font["weight"]][] = [];
    for (const [subset, name] of [["latin", "Inter"], ["latin-ext", "InterExt"]]) {
      for (const weight of [400, 700, 800] as const) {
        files.push([name, `@fontsource/inter/files/inter-${subset}-${weight}-normal.woff`, weight]);
      }
    }
    fontsPromise = Promise.all(
      files.map(async ([name, file, weight]) => ({
        name,
        data: await readFile(require.resolve(file)),
        weight,
        style: "normal" as const,
      })),
    );
  }
  return fontsPromise;
}

// Downloads a product photo and turns it into a JPEG data URI the renderer
// can embed. Returns null if the photo can't be fetched.
export async function loadProductImage(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const sized = new URL(url);
    if (sized.hostname.endsWith("shopify.com")) sized.searchParams.set("width", "1200");
    const response = await fetch(sized, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return null;
    return await imageToDataUri(Buffer.from(await response.arrayBuffer()));
  } catch {
    return null;
  }
}

export async function imageToDataUri(input: Buffer): Promise<string> {
  const jpeg = await sharp(input)
    .rotate()
    .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#FFFFFF" })
    .jpeg({ quality: 88 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

interface Layout {
  padding: number;
  gap: number;
  direction: "column" | "row";
  image: { width: number; height: number };
  text: { width: number; height: number };
  headline: number;
  subline: number;
  cta: number;
  price: number;
  badge: number;
  radius: number;
}

function layoutFor(format: FormatId): Layout {
  if (format === "story") {
    const padding = 80;
    const gap = 56;
    const text = { width: 1080 - padding * 2, height: 470 };
    return {
      padding, gap, direction: "column", text,
      image: { width: text.width, height: 1920 - padding * 2 - gap - text.height },
      headline: 76, subline: 40, cta: 38, price: 44, badge: 40, radius: 40,
    };
  }
  if (format === "landscape") {
    const padding = 40;
    const gap = 40;
    const image = { width: 548, height: 548 };
    return {
      padding, gap, direction: "row", image,
      text: { width: 1200 - padding * 2 - gap - image.width, height: image.height },
      headline: 46, subline: 24, cta: 24, price: 28, badge: 24, radius: 24,
    };
  }
  const padding = 64;
  const gap = 40;
  const text = { width: 1080 - padding * 2, height: 320 };
  return {
    padding, gap, direction: "column", text,
    image: { width: text.width, height: 1080 - padding * 2 - gap - text.height },
    headline: 60, subline: 32, cta: 30, price: 36, badge: 32, radius: 32,
  };
}

function initials(title: string) {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export interface RenderInput {
  template: TemplateId;
  format: FormatId;
  brandColor: string;
  copy: AdCopy;
  productTitle: string;
  imageDataUri: string | null;
}

export function creativeElement(input: RenderInput): ReactNode {
  const { width, height } = FORMATS[input.format];
  const l = layoutFor(input.format);
  const c = paletteFor(input.template, input.brandColor);
  const { copy } = input;
  const imagePad = Math.round(l.image.width * 0.05);
  const bigOffer = input.template === "offer";

  const pill = (style: CSSProperties, text: string) => (
    <div style={{ display: "flex", alignItems: "center", borderRadius: 999, fontWeight: 800, ...style }}>
      {text}
    </div>
  );

  return (
    <div
      style={{
        width, height, display: "flex", flexDirection: l.direction,
        padding: l.padding, gap: l.gap, backgroundColor: c.background,
        fontFamily: "Inter, InterExt", color: c.text,
      }}
    >
      <div
        style={{
          position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
          width: l.image.width, height: l.image.height, borderRadius: l.radius,
          backgroundColor: c.imageBackground, overflow: "hidden",
        }}
      >
        {input.imageDataUri ? (
          <img
            src={input.imageDataUri}
            width={l.image.width - imagePad * 2}
            height={l.image.height - imagePad * 2}
            style={{ objectFit: "contain" }}
            alt=""
          />
        ) : (
          <div style={{ display: "flex", fontSize: l.headline * 2, fontWeight: 800, color: "#D1D5DB" }}>
            {initials(input.productTitle)}
          </div>
        )}
        {copy.badge && !bigOffer
          ? pill(
              {
                position: "absolute", top: l.badge, left: l.badge,
                padding: `${l.badge * 0.4}px ${l.badge * 0.8}px`, fontSize: l.badge,
                backgroundColor: c.badgeBackground, color: c.badgeText,
              },
              copy.badge,
            )
          : null}
      </div>

      <div
        style={{
          display: "flex", flexDirection: "column", justifyContent: "space-between",
          width: l.text.width, height: l.text.height, overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: l.subline * 0.6 }}>
          {bigOffer && (copy.badge || copy.priceLine)
            ? pill(
                {
                  alignSelf: "flex-start", padding: `${l.badge * 0.35}px ${l.badge * 0.8}px`,
                  fontSize: l.badge * 1.2, backgroundColor: c.badgeBackground, color: c.badgeText,
                },
                (copy.badge ?? copy.priceLine) as string,
              )
            : null}
          <div style={{ display: "flex", fontSize: l.headline, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1 }}>
            {copy.headline}
          </div>
          <div style={{ display: "flex", fontSize: l.subline, fontWeight: 400, lineHeight: 1.3, color: c.muted }}>
            {copy.subline}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: l.cta }}>
          {pill(
            {
              padding: `${l.cta * 0.55}px ${l.cta * 1.2}px`, fontSize: l.cta,
              backgroundColor: c.ctaBackground, color: c.ctaText,
            },
            copy.cta,
          )}
          {copy.priceLine && !(bigOffer && !copy.badge) ? (
            <div style={{ display: "flex", fontSize: l.price, fontWeight: 800 }}>{copy.priceLine}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export async function renderCreativePng(input: RenderInput): Promise<Buffer> {
  const { width, height } = FORMATS[input.format];
  const svg = await satori(creativeElement(input) as Parameters<typeof satori>[0], {
    width,
    height,
    fonts: await loadFonts(),
  });
  return new Resvg(svg, { fitTo: { mode: "original" } }).render().asPng();
}

// JPEG keeps previews and downloads small; ad platforms accept it.
export async function renderCreativeJpeg(input: RenderInput): Promise<Buffer> {
  return sharp(await renderCreativePng(input)).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
