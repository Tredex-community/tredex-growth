import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import { toProductFacts, type ProductNode } from "../lib/products";

const PRODUCTS_PAGE_SIZE = 50;
const MAX_PRODUCT_PAGES = 40; // up to 2,000 products per sync for now
const ORDERS_PAGE_SIZE = 100;
const MAX_ORDER_PAGES = 10; // sums revenue over up to 1,000 recent orders

const PRODUCTS_QUERY = `#graphql
  query TredexSyncProducts($first: Int!, $after: String) {
    products(first: $first, after: $after, sortKey: UPDATED_AT, reverse: true) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id title handle status descriptionHtml productType vendor
        totalInventory tracksInventory onlineStoreUrl
        category { name }
        featuredMedia { preview { image { url } } }
        seo { title description }
        mediaCount { count }
        media(first: 10) { nodes { alt mediaContentType } }
        priceRangeV2 {
          minVariantPrice { amount currencyCode }
          maxVariantPrice { amount currencyCode }
        }
        variants(first: 25) { nodes { price compareAtPrice } }
      }
    }
  }`;

const ORDERS_QUERY = `#graphql
  query TredexSyncOrders($first: Int!, $after: String, $q: String) {
    shop { currencyCode }
    ordersCount(query: $q) { count }
    orders(first: $first, after: $after, query: $q, sortKey: CREATED_AT, reverse: true) {
      pageInfo { hasNextPage endCursor }
      nodes { currentTotalPriceSet { shopMoney { amount } } }
    }
  }`;

interface GraphqlResult<T> {
  data?: T;
  errors?: { message: string }[] | { message?: string };
}

async function runQuery<T>(
  admin: AdminApiContext,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  const response = await admin.graphql(query, { variables });
  const json = (await response.json()) as GraphqlResult<T>;
  if (json.errors) {
    const list = Array.isArray(json.errors) ? json.errors : [json.errors];
    throw new Error(
      `Shopify API error: ${list.map((e) => e.message ?? "unknown").join("; ")}`,
    );
  }
  if (!json.data) throw new Error("Shopify API returned no data");
  return json.data;
}

export async function fetchAllProducts(admin: AdminApiContext) {
  const products: ProductNode[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PRODUCT_PAGES; page += 1) {
    const data: {
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: ProductNode[];
      };
    } = await runQuery(admin, PRODUCTS_QUERY, {
      first: PRODUCTS_PAGE_SIZE,
      after,
    });
    products.push(...data.products.nodes);
    if (!data.products.pageInfo.hasNextPage) break;
    after = data.products.pageInfo.endCursor;
  }
  return products;
}

export async function fetchOrderTotals(admin: AdminApiContext, now = new Date()) {
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const q = `created_at:>='${since.toISOString()}'`;
  let after: string | null = null;
  let count = 0;
  let revenue = 0;
  let currency: string | null = null;

  for (let page = 0; page < MAX_ORDER_PAGES; page += 1) {
    const data: {
      shop: { currencyCode: string };
      ordersCount: { count: number } | null;
      orders: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: { currentTotalPriceSet: { shopMoney: { amount: string } } }[];
      };
    } = await runQuery(admin, ORDERS_QUERY, { first: ORDERS_PAGE_SIZE, after, q });
    currency = data.shop.currencyCode;
    if (page === 0) count = data.ordersCount?.count ?? 0;
    for (const order of data.orders.nodes) {
      revenue += Number(order.currentTotalPriceSet.shopMoney.amount) || 0;
    }
    if (!data.orders.pageInfo.hasNextPage) break;
    after = data.orders.pageInfo.endCursor;
  }

  return { count, revenue: Math.round(revenue * 100) / 100, currency };
}

// Pulls products and recent order totals from Shopify into our database.
export async function syncStore(admin: AdminApiContext, shop: string) {
  const run = await prisma.syncRun.create({
    data: { shop, status: "running" },
  });

  try {
    const nodes = await fetchAllProducts(admin);
    const facts = nodes.map(toProductFacts);
    const orders = await fetchOrderTotals(admin);
    const syncedAt = new Date();

    await prisma.$transaction([
      ...facts.map((f) =>
        prisma.productSnapshot.upsert({
          where: { shop_productId: { shop, productId: f.productId } },
          create: { shop, ...f, syncedAt },
          update: { ...f, syncedAt },
        }),
      ),
      // Remove products that were deleted in Shopify since the last sync.
      prisma.productSnapshot.deleteMany({
        where: { shop, productId: { notIn: facts.map((f) => f.productId) } },
      }),
    ]);

    return await prisma.syncRun.update({
      where: { id: run.id },
      data: {
        status: "success",
        finishedAt: new Date(),
        productCount: facts.length,
        orders30d: orders.count,
        revenue30d: orders.revenue,
        currency: orders.currency,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.syncRun.update({
      where: { id: run.id },
      data: { status: "failed", finishedAt: new Date(), error: message.slice(0, 1000) },
    });
    throw error;
  }
}

export function latestSync(shop: string) {
  return prisma.syncRun.findFirst({
    where: { shop, status: "success" },
    orderBy: { startedAt: "desc" },
  });
}
