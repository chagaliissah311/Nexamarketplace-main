import { serve } from "inngest/next";
import { inngest } from "../../../inngest/client"; 
import { 
  syncUserCreation, 
  syncUserUpdation,
  syncUserDeletion,
  nightlyPriceAlertsEngine,
  expireUnpaidMpesaOrders,
  expireStaleVotes,
  onRentalBookingDecided,
  sendNotification,
  eventJourneyAutomation,
  fulfillPaidOrders,
} from "../../../inngest/functions"; 

// Forces Next.js App Router to process every incoming Clerk/Inngest sync as dynamic execution
export const dynamic = "force-dynamic";

export const { GET, POST, PUT } = serve({
  client: inngest,
  skipSignatureValidation: process.env.NODE_ENV !== "production",
  functions: [
    syncUserCreation, 
    syncUserUpdation,
    syncUserDeletion,
    nightlyPriceAlertsEngine,
    expireUnpaidMpesaOrders,
    expireStaleVotes,
    onRentalBookingDecided,
    sendNotification,
    eventJourneyAutomation,
    fulfillPaidOrders,
  ],
});
