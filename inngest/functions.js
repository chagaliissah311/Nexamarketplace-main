import { inngest } from './client'
import prisma from '../lib/prisma'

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

// ✅ FIXED: Combined configurations into the 1st argument so the handler function is exactly the 2nd argument.
export const nightlyPriceAlertsEngine = inngest.createFunction(
  { 
    id: "nexa-nightly-price-alerts",
    name: "Nexa Nightly Price Alerts",
    cron: "0 2 * * *" // The cron trigger belongs inside the configuration object
  },
  async ({ step }) => {
    
    const savedProfiles = await step.run("retrieve-active-monitors", async () => {
      return await prisma.savedSearch.findMany({
        include: { user: true }
      });
    });

    if (savedProfiles.length === 0) return { message: "No search profiles found to track." };

    const triggeredAlerts = [];

    for (const profile of savedProfiles) {
      // ✅ FIX: step.run results must be returned to a variable if needed outside the scope, and await rules apply.
      const alertResult = await step.run(`evaluate-profile-${profile.id}`, async () => {
        const savedFilters = profile.filters || {};
        const where = {};

        if (Array.isArray(savedFilters.category) && savedFilters.category.length > 0) {
          where.category = { in: savedFilters.category };
        }

        if (Array.isArray(savedFilters.type) && savedFilters.type.length > 0) {
          where.type = { in: savedFilters.type };
        }

        if (savedFilters.priceMin !== undefined) {
          where.price = { ...(where.price || {}), gte: savedFilters.priceMin };
        }

        if (savedFilters.priceMax !== undefined) {
          where.price = { ...(where.price || {}), lte: savedFilters.priceMax };
        }

        if (savedFilters.storeName) {
          where.store = { name: savedFilters.storeName };
        }

        const matchedProducts = await prisma.product.findMany({
          where,
          include: { store: true },
          take: 10,
        });

        const uniqueMatches = Array.from(new Map(matchedProducts.map(m => [m.id, m])).values());
        const validPriceDrops = uniqueMatches.filter(hit => hit.price < hit.mrp);

        await prisma.savedSearch.update({
          where: { id: profile.id },
          data: { lastChecked: new Date() }
        });

        if (validPriceDrops.length > 0 || uniqueMatches.length > 0) {
          return {
            email: profile.user.email,
            userId: profile.userId,
            query: profile.query,
            newMatchesCount: uniqueMatches.length,
            priceDropsCount: validPriceDrops.length,
            items: uniqueMatches.map(m => ({ name: m.name, price: m.price })),
          };
        }
        return null;
      });

      if (alertResult) {
        triggeredAlerts.push(alertResult);
      }
    }

    return { 
      totalEvaluated: savedProfiles.length, 
      alertsGenerated: triggeredAlerts.length,
      dispatchedLogSummary: triggeredAlerts 
    };
  }
);
