import { randomUUID } from "node:crypto";

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

export async function sendDonationReminderEmail({ to, donorName, campaignTitle, amountCents, dueAt, dashboardUrl }) {
  if (!to) return { sent: false, reason: "missing-recipient" };
  const amountKes = (Number(amountCents) / 100).toLocaleString("en-KE");
  const name = escapeHtml(donorName || "there");
  const campaign = escapeHtml(campaignTitle || "your campaign");
  const date = escapeHtml(new Date(dueAt).toLocaleDateString("en-KE", { dateStyle: "long" }));
  const url = escapeHtml(dashboardUrl);
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#1f2937"><h2>Your monthly donation is coming up</h2><p>Hi ${name},</p><p>Your KES ${amountKes} monthly support for <strong>${campaign}</strong> is scheduled for ${date}.</p><p>For your security, M-Pesa will send a fresh STK prompt for every monthly donation. No payment completes unless you approve that prompt on your phone.</p><p><a href="${url}" style="display:inline-block;background:#047857;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600">Manage monthly donations</a></p><p>You can cancel this plan at any time from your donor dashboard.</p></div>`;

  if (process.env.NODE_ENV === "test") return { sent: true, provider: "stub", id: `stub-${randomUUID()}`, html };
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is required to send recurring donation reminders");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.DONATION_RECEIPT_EMAIL_FROM || process.env.TICKET_EMAIL_FROM || "NexaAfriqa <receipts@nexaafriqa.com>",
      to: [to],
      subject: `Your monthly donation for ${campaignTitle || "NexaAfriqa Fundraising"}`,
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Recurring donation reminder failed: ${result.message || response.status}`);
  return { sent: true, provider: "resend", id: result.id };
}

export async function sendFundraisingEmail({ to, subject, heading, message, actionLabel, actionUrl }) {
  if (!to) return { sent: false, reason: "missing-recipient" };
  const safeHeading = escapeHtml(heading);
  const safeMessage = escapeHtml(message);
  const safeActionUrl = actionUrl ? escapeHtml(actionUrl) : null;
  const action = actionLabel && safeActionUrl ? `<p><a href="${safeActionUrl}" style="display:inline-block;background:#047857;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none;font-weight:600">${escapeHtml(actionLabel)}</a></p>` : "";
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#1f2937"><h2>${safeHeading}</h2><p>${safeMessage}</p>${action}<p>NexaAfriqa Fundraising</p></div>`;
  if (process.env.NODE_ENV === "test") return { sent: true, provider: "stub", html };
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is required to send fundraising email");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.DONATION_RECEIPT_EMAIL_FROM || process.env.TICKET_EMAIL_FROM || "NexaAfriqa <receipts@nexaafriqa.com>",
      to: [to], subject, html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Fundraising email failed: ${result.message || response.status}`);
  return { sent: true, provider: "resend", id: result.id };
}