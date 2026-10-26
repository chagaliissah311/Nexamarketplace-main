import { serve } from "inngest/next";
import { inngest } from "../../../inngest/client"; 
import { generateTicketPdf } from "../../../inngest/ticketPdf";
import { 
  syncUserCreation, 
  syncUserUpdation,
  syncUserDeletion,
  nightlyPriceAlertsEngine,
  expireUnpaidMpesaOrders,
  releaseDueAmbassadorCommissions,
  expireStaleVotes,
  onRentalBookingDecided,
  sendNotification,
  eventJourneyAutomation,
  fulfillPaidOrders,
  reconcileStaleFundraisingDonations,
  emailFundraisingDonationReceipt,
  smsFundraisingDonationConfirmation,
  emailFundraisingMilestoneNotifications,
  emailFundraisingCampaignUpdate,
  remindUpcomingFundraisingRecurringDonations,
  processDueFundraisingRecurringDonations,
  reindexRentalAvailability,
  notifyRentalAvailabilityWatches,
  remindStaleRentalAvailability,
  expireStayPaymentHolds,
  confirmStayBookingEmail,
  reconcileStaleStayPayments,
} from "../../../inngest/functions"; 

// Forces Next.js App Router to process every incoming Clerk/Inngest sync as dynamic execution
export const dynamic = "force-dynamic";

export const { GET, POST, PUT } = serve({
  client: inngest,
  skipSignatureValidation: process.env.NODE_ENV !== "production",
  functions: [
    generateTicketPdf,
    syncUserCreation, 
    syncUserUpdation,
    syncUserDeletion,
    nightlyPriceAlertsEngine,
    expireUnpaidMpesaOrders,
    releaseDueAmbassadorCommissions,
    expireStaleVotes,
    onRentalBookingDecided,
    sendNotification,
    eventJourneyAutomation,
    fulfillPaidOrders,
    reconcileStaleFundraisingDonations,
    emailFundraisingDonationReceipt,
    smsFundraisingDonationConfirmation,
    emailFundraisingMilestoneNotifications,
    emailFundraisingCampaignUpdate,
    remindUpcomingFundraisingRecurringDonations,
    processDueFundraisingRecurringDonations,
    reindexRentalAvailability,
    notifyRentalAvailabilityWatches,
    remindStaleRentalAvailability,
    expireStayPaymentHolds,
    confirmStayBookingEmail,
    reconcileStaleStayPayments,
  ],
});
