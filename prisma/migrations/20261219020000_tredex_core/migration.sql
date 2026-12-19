-- CreateTable
CREATE TABLE "ShopProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "sells" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "countries" TEXT NOT NULL,
    "monthlyBudget" REAL NOT NULL,
    "budgetCurrency" TEXT NOT NULL DEFAULT 'USD',
    "goal" TEXT NOT NULL,
    "onboardedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ProductSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "productType" TEXT,
    "categoryName" TEXT,
    "vendor" TEXT,
    "descriptionWords" INTEGER NOT NULL,
    "imageCount" INTEGER NOT NULL,
    "imagesMissingAlt" INTEGER NOT NULL,
    "minPrice" REAL NOT NULL,
    "maxPrice" REAL NOT NULL,
    "currency" TEXT NOT NULL,
    "zeroPriceVariants" INTEGER NOT NULL,
    "compareAtNotHigher" INTEGER NOT NULL,
    "totalInventory" INTEGER,
    "tracksInventory" BOOLEAN NOT NULL,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "onlineStoreUrl" TEXT,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "status" TEXT NOT NULL,
    "productCount" INTEGER NOT NULL DEFAULT 0,
    "orders30d" INTEGER NOT NULL DEFAULT 0,
    "revenue30d" REAL NOT NULL DEFAULT 0,
    "currency" TEXT,
    "error" TEXT
);

-- CreateTable
CREATE TABLE "HealthReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "score" INTEGER NOT NULL,
    "data" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopProfile_shop_key" ON "ShopProfile"("shop");

-- CreateIndex
CREATE INDEX "ProductSnapshot_shop_idx" ON "ProductSnapshot"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSnapshot_shop_productId_key" ON "ProductSnapshot"("shop", "productId");

-- CreateIndex
CREATE INDEX "SyncRun_shop_startedAt_idx" ON "SyncRun"("shop", "startedAt");

-- CreateIndex
CREATE INDEX "HealthReport_shop_createdAt_idx" ON "HealthReport"("shop", "createdAt");
