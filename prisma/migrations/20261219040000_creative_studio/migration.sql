-- AlterTable
ALTER TABLE "ProductSnapshot" ADD COLUMN "imageUrl" TEXT;
ALTER TABLE "ProductSnapshot" ADD COLUMN "summary" TEXT;
ALTER TABLE "ProductSnapshot" ADD COLUMN "bestDiscountPct" INTEGER;

-- CreateTable
CREATE TABLE "Creative" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productTitle" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "brandColor" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "subline" TEXT NOT NULL,
    "cta" TEXT NOT NULL,
    "badge" TEXT,
    "priceLine" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "Creative_shop_createdAt_idx" ON "Creative"("shop", "createdAt");
