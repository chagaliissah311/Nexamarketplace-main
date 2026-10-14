import { captureException } from "@/lib/sentry";
import { reconcileStaleMpesaDonation, reconcileStalePesapalDonation, reconcileStalePayHeroDonation } from "./donation-callback.service.js";
import { listStaleMpesaDonationIds, listStalePesapalDonationIds, listStalePayHeroDonationIds } from "./donation.service.js";

export async function runStaleMpesaDonationReconciliation({ step, now = new Date() }) {
  let activeDonationId;
  try {
    const cutoff = new Date(now.getTime() - 5 * 60 * 1000);
    const mpesaDonationIds = await step.run("find-stale-mpesa-donations", () => listStaleMpesaDonationIds(cutoff, 100));
    const pesapalDonationIds = await step.run("find-stale-pesapal-donations", () => listStalePesapalDonationIds(cutoff, 100));
    const payheroDonationIds = await step.run("find-stale-payhero-donations", () => listStalePayHeroDonationIds(cutoff, 100));
    const donationIds = [...new Set([...mpesaDonationIds, ...pesapalDonationIds, ...payheroDonationIds])];
    const results = [];

    for (const donationId of mpesaDonationIds) {
      activeDonationId = donationId;
      results.push(await step.run(`reconcile-fundraising-donation-${donationId}`, () => reconcileStaleMpesaDonation(donationId)));
    }

    for (const donationId of pesapalDonationIds) {
      activeDonationId = donationId;
      results.push(await step.run(`reconcile-fundraising-pesapal-donation-${donationId}`, () => reconcileStalePesapalDonation(donationId)));
    }

    for (const donationId of payheroDonationIds) {
      activeDonationId = donationId;
      results.push(await step.run(`reconcile-fundraising-payhero-donation-${donationId}`, () => reconcileStalePayHeroDonation(donationId)));
    }

    return {
      scannedCount: donationIds.length,
      confirmedCount: results.filter((result) => result.status === "confirmed").length,
      failedCount: results.filter((result) => result.status === "failed").length,
      pendingCount: results.filter((result) => !result.reconciled).length,
    };
  } catch (error) {
    captureException(error, { job: "reconcile-stale-fundraising-donations", donationId: activeDonationId });
    throw error;
  }
}
