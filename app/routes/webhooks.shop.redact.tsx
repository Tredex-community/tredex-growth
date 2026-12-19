import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { deleteShopData } from "../services/profile.server";

// Mandatory privacy webhook, sent 48 hours after a store uninstalls the app.
// Deletes everything we hold about that store.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}: deleting shop data`);
  await deleteShopData(shop);
  return new Response();
};
