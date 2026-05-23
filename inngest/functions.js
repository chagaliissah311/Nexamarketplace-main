import { inngest } from './client'
import prisma from '../lib/prisma'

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
                    // Safe array drilling for email
                    email: data.email_addresses?.[0]?.email_address || "",
                    name: fullName || "User",
                    // FIX: This safely catches both your test payload AND real Clerk webhooks
                    image: data.image_url || data.profile_image_url || null,
                }
            });
            
            console.log("Database write successful:", newUser);
            return { success: true, user: newUser };
        } catch (error) {
            console.error("PRISMA COLD CRASH:", error);
            // Throwing standard Error tells the Inngest Dev Server to immediately turn RED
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