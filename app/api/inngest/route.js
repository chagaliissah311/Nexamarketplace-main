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
} from "../../../inngest/functions"; 

// Forces Next.js App Router to process every incoming Clerk/Inngest sync as dynamic execution
export const dynamic = "force-dynamic";

export const { GET, POST, PUT } = serve({
  client: inngest,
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
  ],
});
