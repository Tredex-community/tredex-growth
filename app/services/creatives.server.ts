import prisma from "../db.server";
import type { AdCopy, CopyProduct } from "../lib/adcopy";
import { FORMAT_IDS, type FormatId, type TemplateId } from "../lib/creative";
import { loadProductImage, renderCreativeJpeg } from "./creative-render.server";

export interface StudioProduct extends CopyProduct {
  productId: string;
  imageUrl: string | null;
}

export async function listStudioProducts(shop: string): Promise<StudioProduct[]> {
  const rows = await prisma.productSnapshot.findMany({
    where: { shop, status: "ACTIVE" },
    orderBy: { title: "asc" },
    select: {
      productId: true,
      title: true,
      imageUrl: true,
      summary: true,
      minPrice: true,
      maxPrice: true,
      currency: true,
      bestDiscountPct: true,
    },
  });
  return rows;
}

export interface DesignSpec {
  productId: string;
  productTitle: string;
  imageUrl: string | null;
  template: TemplateId;
  brandColor: string;
  copy: AdCopy;
}

export async function renderDesign(spec: DesignSpec, formats: FormatId[] = FORMAT_IDS) {
  const imageDataUri = await loadProductImage(spec.imageUrl);
  const images: Partial<Record<FormatId, string>> = {};
  for (const format of formats) {
    const jpeg = await renderCreativeJpeg({
      template: spec.template,
      format,
      brandColor: spec.brandColor,
      copy: spec.copy,
      productTitle: spec.productTitle,
      imageDataUri,
    });
    images[format] = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  }
  return { images, photoFound: imageDataUri !== null };
}

export function saveCreative(shop: string, spec: DesignSpec) {
  return prisma.creative.create({
    data: {
      shop,
      productId: spec.productId,
      productTitle: spec.productTitle,
      template: spec.template,
      brandColor: spec.brandColor,
      headline: spec.copy.headline,
      subline: spec.copy.subline,
      cta: spec.copy.cta,
      badge: spec.copy.badge,
      priceLine: spec.copy.priceLine,
    },
  });
}

export function listCreatives(shop: string) {
  return prisma.creative.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
}

export async function getCreativeSpec(shop: string, id: string): Promise<DesignSpec | null> {
  const creative = await prisma.creative.findFirst({ where: { shop, id } });
  if (!creative) return null;
  const product = await prisma.productSnapshot.findUnique({
    where: { shop_productId: { shop, productId: creative.productId } },
    select: { imageUrl: true },
  });
  return {
    productId: creative.productId,
    productTitle: creative.productTitle,
    imageUrl: product?.imageUrl ?? null,
    template: creative.template as TemplateId,
    brandColor: creative.brandColor,
    copy: {
      headline: creative.headline,
      subline: creative.subline,
      cta: creative.cta,
      badge: creative.badge,
      priceLine: creative.priceLine,
    },
  };
}

export function deleteCreative(shop: string, id: string) {
  return prisma.creative.deleteMany({ where: { shop, id } });
}
