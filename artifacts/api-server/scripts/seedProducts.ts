// Idempotent seed script: creates the "MyTravelPal Premium — Founding
// Member Lifetime Access" product + $19 one-time price in Stripe.
//
// Run:  pnpm --filter @workspace/api-server exec tsx scripts/seedProducts.ts
import { getUncachableStripeClient } from "../src/lib/stripeClient";

const PRODUCT_NAME = "MyTravelPal Premium — Founding Member Lifetime Access";
const PRODUCT_LOOKUP = "mytravelpal_premium_lifetime"; // used on the Price
const PRICE_AMOUNT_CENTS = 1900;

async function main() {
  const stripe = await getUncachableStripeClient();

  // 1. Find or create the product (search by name).
  let product;
  const search = await stripe.products.search({
    query: `name:'${PRODUCT_NAME.replace(/'/g, "\\'")}' AND active:'true'`,
  });
  if (search.data.length > 0) {
    product = search.data[0];
    console.log(`✔ Product already exists: ${product.id}`);
  } else {
    product = await stripe.products.create({
      name: PRODUCT_NAME,
      description:
        "Lifetime access to MyTravelPal Premium. Unlimited Travel Blueprints, unlimited saved trips, premium checklists, advanced budget insights, and all future premium features.",
      metadata: {
        slug: "mytravelpal-premium-lifetime",
        tier: "founding",
      },
    });
    console.log(`✔ Created product: ${product.id}`);
  }

  // 2. Find or create the $19 USD one-time price with our lookup_key.
  const existingPrices = await stripe.prices.list({
    lookup_keys: [PRODUCT_LOOKUP],
    active: true,
    limit: 1,
  });
  let price = existingPrices.data[0];
  if (price) {
    console.log(`✔ Price already exists: ${price.id} ($${price.unit_amount! / 100})`);
  } else {
    price = await stripe.prices.create({
      product: product.id,
      unit_amount: PRICE_AMOUNT_CENTS,
      currency: "usd",
      lookup_key: PRODUCT_LOOKUP,
      nickname: "Founding Member Lifetime",
    });
    console.log(`✔ Created price: ${price.id} ($${PRICE_AMOUNT_CENTS / 100})`);
  }

  console.log("\n🎉 Done.");
  console.log(`   Product: ${product.id}`);
  console.log(`   Price:   ${price.id}  (lookup_key: ${PRODUCT_LOOKUP})`);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
