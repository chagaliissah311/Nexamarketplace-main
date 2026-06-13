import { serve } from "inngest/next";
import { inngest } from "../../../inngest/client"; 
import { 
  syncUserCreation, 
  syncUserUpdation, 
  syncUserDeletion,
  syncProductToAlgolia,       // 🌟 New: Syncs database product mutations to Algolia
  removeProductFromAlgolia,  // 🌟 New: Deletes items from Algolia index on removal
  nightlyPriceAlertsEngine 
} from "../../../inngest/functions"; 

// Forces Next.js App Router to process every incoming Clerk/Inngest sync as dynamic execution
export const dynamic = "force-dynamic";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    syncUserCreation, 
    syncUserUpdation,
    syncUserDeletion,
    syncProductToAlgolia,     // 🌟 Registered for background database mapping
    removeProductFromAlgolia,  // 🌟 Registered for index deletions
    nightlyPriceAlertsEngine, 
  ],
});