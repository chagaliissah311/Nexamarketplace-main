import { inngest } from './client'
import prisma from '../lib/prisma'
import { algoliasearch } from "algoliasearch"

// 🚀 Initialize Algolia Client using the Admin Key (Required for writing/deleting indices)
const algoliaClient = algoliasearch(
  process.env.NEXT_PUBLIC_ALGOLIA_APP_ID || "",
  process.env.ALGOLIA_ADMIN_API_KEY || ""
);

// =========================================================================
// 1. CLERK USER WEBHOOK SYNCHRONIZATION FUNCTIONS
// =========================================================================

// Inngest function to save user data when they sign up
export const syncUserCreation = inngest.createFunction(
    { 
        id: "sync-user-create",
        triggers: [{ event: 'clerk/user.created' }] 
    },
    async ({ event }) => { 
        const { data } = event;
        
        console.log("Inngest Triggered: sync-user-create received data:", JSON.stringify(data, null, 2));

        if (!data || !data.id) {
            throw new Error("Aborting: Missing user ID in webhook payload data context.");
        }

        const fullName = [data.first_name, data.last_name].filter(Boolean).join(" ");

        try {
            console.log(`Prisma: Writing user record to Neon for ID: ${data.id}...`);
            
            const newUser = await prisma.user.create({
                data: {
                    id: data.id,
                    email: data.email_addresses?.[0]?.email_address || "",
                    name: fullName || "User",
                    image: data.image_url || data.profile_image_url || null,
                }
            });
            
            console.log("Database write successful:", newUser);
            return { success: true, user: newUser };
        } catch (error) {
            console.error("PRISMA COLD CRASH:", error);
            throw new Error(`Prisma Insert Failed: ${error.message}`);
        }
    }
);

// Inngest function to update user data when they edit profile information
export const syncUserUpdation = inngest.createFunction(
    { 
        id: "sync-user-update",
        triggers: [{ event: 'clerk/user.updated' }] 
    },
    async ({ event }) => {
        const { data } = event;
        const fullName = [data.first_name, data.last_name].filter(Boolean).join(" ");

        try {
            await prisma.user.update({
                where: { id: data.id },
                data: {
                    email: data.email_addresses?.[0]?.email_address || "",
                    name: fullName || "User",
                    image: data.image_url || data.profile_image_url || null,
                }
            });
            return { success: true };
        } catch (error) {
            console.error("PRISMA UPDATE CRASH:", error);
            throw new Error(`Prisma Update Failed: ${error.message}`);
        }
    }
);

// Inngest function to delete user data from the database 
export const syncUserDeletion = inngest.createFunction(
    { 
        id: "sync-user-deletion",
        triggers: [{ event: "clerk/user.deleted" }] 
    },
    async ({ event }) => {
        const { data } = event;
        
        try {
            await prisma.user.delete({
                where: { id: data.id }
            });
            return { success: true };
        } catch (error) {
            console.error("PRISMA DELETION CRASH:", error);
            throw new Error(`Prisma Deletion Failed: ${error.message}`);
        }
    }
);

// =========================================================================
// 2. PRODUCT INDEX SYNCHRONIZATION ENGINE (DB -> ALGOLIA)
// =========================================================================

/**
 * Syncs a newly created or updated product to the Algolia index
 * Triggers on: 'product/upserted'
 */
export const syncProductToAlgolia = inngest.createFunction(
  { id: "sync-product-to-algolia" },
  { triggers: [{ event: "product/upserted" }] },
  async ({ event, step }) => {
    const { productId } = event.data;

    if (!productId) {
      throw new Error("Aborting: Missing productId in event payload.");
    }

    // 1. Fetch the fresh product details from your database
    const product = await step.run("fetch-product-from-db", async () => {
      return await prisma.product.findUnique({
        where: { id: productId },
        include: {
          store: true, // Captures details if items are categorized by vendor/store
        }
      });
    });

    if (!product) {
      return { message: `Product ${productId} not found in database. Skipping sync.` };
    }

    // 2. Format the record for Algolia mapping (Algolia strictly requires an 'objectID')
    const algoliaRecord = {
      objectID: product.id,
      name: product.name,
      description: product.description,
      price: product.price,
      mrp: product.mrp || product.price,
      category: product.category ? [product.category] : [], 
      type: product.type ? [product.type] : [],
      storeName: product.store?.name || "Unknown Store",
      image: product.images?.[0] || null,
      updatedAt_timestamp: Math.floor(new Date(product.updatedAt).getTime() / 1000),
    };

    // 3. Save or overwrite the record inside your targeted Algolia search index
    await step.run("save-to-algolia-index", async () => {
      await algoliaClient.saveObject({
        indexName: "products",
        body: algoliaRecord,
      });
    });

    return { success: true, objectID: product.id };
  }
);

/**
 * Removes a deleted product from the Algolia index
 * Triggers on: 'product/deleted'
 */
export const removeProductFromAlgolia = inngest.createFunction(
  { id: "remove-product-from-algolia" },
  { triggers: [{ event: "product/deleted" }] },
  async ({ event, step }) => {
    const { productId } = event.data;

    if (!productId) {
      throw new Error("Aborting: Missing productId for deletion validation context.");
    }

    // Remove the object directly from the index using its ID record configuration
    await step.run("delete-from-algolia-index", async () => {
      await algoliaClient.deleteObject({
        indexName: "products",
        objectID: productId,
      });
    });

    return { success: true, removedID: productId };
  }
);

// =========================================================================
// 3. NIGHTLY SAVED SEARCHES & PRICE-DROP ALERTS CRON ENGINE
// =========================================================================

export const nightlyPriceAlertsEngine = inngest.createFunction(
  { id: "nexa-nightly-price-alerts" },
  { cron: "0 2 * * *" }, // Triggers completely automatically at 2:00 AM every night
  async ({ step }) => {
    
    // Fetch active client search tracking profiles from database
    const savedProfiles = await step.run("retrieve-active-monitors", async () => {
      return await prisma.savedSearch.findMany({
        include: { user: true }
      });
    });

    if (savedProfiles.length === 0) return { message: "No search profiles found to track." };

    const triggeredAlerts = [];

    // Scan each registered monitor inside your processing matrix
    for (const profile of savedProfiles) {
      await step.run(`evaluate-profile-${profile.id}`, async () => {
        const twentyFourHoursAgo = Math.floor((Date.now() - 24 * 60 * 60 * 1000) / 1000);
        
        // Assemble Algolia filtering strings safely
        const facetFilters = [];
        const numericFilters = [`updatedAt_timestamp >= ${twentyFourHoursAgo}`];

        const savedFilters = profile.filters || {};

        // Parse individual facets explicitly mapped out from InstantSearch state keys
        if (Array.isArray(savedFilters.category)) {
          savedFilters.category.forEach(cat => facetFilters.push(`category:${cat}`));
        }
        if (Array.isArray(savedFilters.type)) {
          savedFilters.type.forEach(t => facetFilters.push(`type:${t}`));
        }
        if (Array.isArray(savedFilters.storeName)) {
          savedFilters.storeName.forEach(s => facetFilters.push(`storeName:${s}`));
        }

        // Parse explicit price limits bounds
        if (savedFilters.priceMin !== undefined) numericFilters.push(`price >= ${savedFilters.priceMin}`);
        if (savedFilters.priceMax !== undefined) numericFilters.push(`price <= ${savedFilters.priceMax}`);

        // Query your live Algolia production search index
        const response = await algoliaClient.search({
          requests: [
            {
              indexName: "products",
              query: profile.query,
              facetFilters: facetFilters,
              numericFilters: numericFilters,
              hitsPerPage: 5
            }
          ]
        });

        const latestMatches = response.results[0]?.hits || [];
        const validPriceDrops = latestMatches.filter(hit => hit.price < hit.mrp);

        if (validPriceDrops.length > 0 || latestMatches.length > 0) {
          triggeredAlerts.push({
            email: profile.user.email,
            userId: profile.userId,
            query: profile.query,
            newMatchesCount: latestMatches.length,
            priceDropsCount: validPriceDrops.length,
            items: latestMatches.map(m => ({ name: m.name, price: m.price }))
          });

          // 💡 PLACEHOLDER FOR DISPATCH LOGIC:
          // You can call your Resend provider dispatch method here or update an 
          // in-app notification dashboard table to populate a client-side Redux alert notification stream.
        }

        // Bump the lastChecked tracking property field forward
        await prisma.savedSearch.update({
          where: { id: profile.id },
          data: { lastChecked: new Date() }
        });
      });
    }

    return { 
      totalEvaluated: savedProfiles.length, 
      alertsGenerated: triggeredAlerts.length,
      dispatchedLogSummary: triggeredAlerts 
    };
  }
);