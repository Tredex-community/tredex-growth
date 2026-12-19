import prisma from "../db.server";
import type { OnboardingInput } from "../lib/onboarding";

export function getProfile(shop: string) {
  return prisma.shopProfile.findUnique({ where: { shop } });
}

export function saveProfile(shop: string, input: OnboardingInput) {
  return prisma.shopProfile.upsert({
    where: { shop },
    create: { shop, ...input },
    update: { ...input },
  });
}

// Removes everything we store about a shop (used by the shop/redact webhook).
export async function deleteShopData(shop: string) {
  await prisma.$transaction([
    prisma.creative.deleteMany({ where: { shop } }),
    prisma.healthReport.deleteMany({ where: { shop } }),
    prisma.syncRun.deleteMany({ where: { shop } }),
    prisma.productSnapshot.deleteMany({ where: { shop } }),
    prisma.shopProfile.deleteMany({ where: { shop } }),
    prisma.session.deleteMany({ where: { shop } }),
  ]);
}
