import prisma from "../db.server";
import { buildReport, type HealthReportData } from "../lib/health";
import type { ProductFacts } from "../lib/products";
import { latestSync } from "./sync.server";

// Scores the products from the latest sync and saves the report.
export async function runHealthCheck(shop: string) {
  const [snapshots, sync] = await Promise.all([
    prisma.productSnapshot.findMany({ where: { shop } }),
    latestSync(shop),
  ]);

  const facts: ProductFacts[] = snapshots.map((s) => ({
    productId: s.productId,
    title: s.title,
    handle: s.handle,
    status: s.status,
    productType: s.productType,
    categoryName: s.categoryName,
    vendor: s.vendor,
    descriptionWords: s.descriptionWords,
    imageCount: s.imageCount,
    imagesMissingAlt: s.imagesMissingAlt,
    minPrice: s.minPrice,
    maxPrice: s.maxPrice,
    currency: s.currency,
    zeroPriceVariants: s.zeroPriceVariants,
    compareAtNotHigher: s.compareAtNotHigher,
    totalInventory: s.totalInventory,
    tracksInventory: s.tracksInventory,
    seoTitle: s.seoTitle,
    seoDescription: s.seoDescription,
    onlineStoreUrl: s.onlineStoreUrl,
    imageUrl: s.imageUrl,
    summary: s.summary,
    bestDiscountPct: s.bestDiscountPct,
  }));

  const report = buildReport(facts, { orders30d: sync?.orders30d ?? 0 });

  const saved = await prisma.healthReport.create({
    data: { shop, score: report.score, data: JSON.stringify(report) },
  });
  return { ...report, id: saved.id, createdAt: saved.createdAt.toISOString() };
}

export async function latestHealthReport(shop: string) {
  const row = await prisma.healthReport.findFirst({
    where: { shop },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;
  const report = JSON.parse(row.data) as HealthReportData;
  return { ...report, id: row.id, createdAt: row.createdAt.toISOString() };
}
