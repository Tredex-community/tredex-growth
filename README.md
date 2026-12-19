# Tredex Growth

An AI growth manager for Shopify stores, built by Tredex. It gets small and new stores their first sales, then keeps sales coming, and reports in plain language what it did.

## What works today

- **Onboarding:** five questions about what the store sells, who buys, which countries, the monthly ad budget and the main goal.
- **Store sync:** reads every product and the last 30 days of orders through the Shopify Admin API.
- **Store health check:** scores each active product (photos, alt text, description, prices, fake discounts, stock, category, search listing) and lists the biggest fixes first.
- **Creative studio:** pick a product, choose one of three messages written from its real details, pick a style (Clean, Bold or Offer) and brand colour, then preview and download ads in three sizes: square 1080×1080, story 1080×1920 and landscape 1200×628. Prices and discount badges always come from the product's real data. Saved designs can be downloaded again at any time.
- **Privacy webhooks:** the three webhooks Shopify requires for public apps.

Coming next: video ads in the studio, Meta ads autopilot, weekly report.

### Optional: AI copywriting

The studio writes ad copy from rules by default. To have Claude write it instead, add your Anthropic API key before starting the app:

```shell
export ANTHROPIC_API_KEY=your-key-here
shopify app dev
```

In Codespaces you can save it once under GitHub **Settings → Codespaces → Secrets** as `ANTHROPIC_API_KEY`. `AI_MODEL` changes the model (default `claude-sonnet-5-5`).

## Run it from a phone (GitHub Codespaces)

1. On GitHub, open this repository, tap **Code**, then the **Codespaces** tab, then **Create codespace on main**. Use "Desktop site" in Chrome if the button is hidden.
2. Wait for setup to finish. It installs Node.js, the Shopify CLI and the app's packages.
3. In the terminal at the bottom, connect the code to your Partner account:

   ```shell
   shopify app config link
   ```

   Open the login link it shows, sign in with the **Tredex** Partner account, then choose **Create a new app** and name it **Tredex Growth**.

4. Set up the database once:

   ```shell
   npm run setup
   ```

5. Start the app:

   ```shell
   shopify app dev
   ```

   Pick your development store when asked (or let it create one). When it's running, press **P** or open the preview link it prints, and install the app on the store.

6. In the app, go through **Setup**. It syncs the store and opens **Store health**.

After pulling new code, run `npm install && npm run setup` again before `shopify app dev`, so new packages and database changes are applied.

Stop the app with `Ctrl + C`. Stop the codespace from github.com/codespaces when you're done, so it doesn't use your free hours.

## Commands

| Command | What it does |
| --- | --- |
| `shopify app dev` | Runs the app against a development store |
| `npm test` | Runs the unit tests (health check, product mapping, onboarding) |
| `npm run typecheck` | Type checks the code |
| `npm run lint` | Lints the code |
| `npm run build` | Builds for production |

## How the code is organised

| Path | Purpose |
| --- | --- |
| `app/lib/` | Pure logic with tests: health rules (`health.ts`), product mapping (`products.ts`), onboarding validation (`onboarding.ts`), ad copy (`adcopy.ts`), ad formats and colours (`creative.ts`) |
| `app/services/` | Server code: Shopify sync, health reports, store profile, ad rendering (`creative-render.server.tsx`), saved designs, AI copy |
| `app/routes/app._index.tsx` | Home: sales, health score, setup |
| `app/routes/app.onboarding.tsx` | The five setup questions |
| `app/routes/app.health.tsx` | Full health report per product |
| `app/routes/app.studio.tsx` | Creative studio |
| `app/routes/webhooks.*` | Uninstall, scope and privacy webhooks |
| `prisma/` | Database schema and migrations (SQLite for development) |
| `tests/` | Unit tests |

## Before going live

- Switch the database from SQLite to PostgreSQL and host the app (the `Dockerfile` is ready).
- Orders are protected customer data: request access to it in the Partner Dashboard before submitting to the App Store.
- Charges must go through Shopify's Billing API.

Built on Shopify's [React Router app template](https://github.com/Shopify/shopify-app-template-react-router) (MIT licence, see `THIRD_PARTY_LICENSE_shopify-app-template.md`).
