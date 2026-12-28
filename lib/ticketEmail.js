import { randomUUID } from 'crypto';
import { resolveEventBranding, safeEventBrandLogoUrl } from "./eventBranding.js";

const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export function buildTicketEmailHtml({ attendeeName, eventTitle, ticketCode, ticketTier, eventDate, venue, qrCodeUrl, receiptUrl, ticketAccessUrl, guestCheckout = false, event, branding: suppliedBranding }) {
  const branding = suppliedBranding || resolveEventBranding(event);
  const brandLogo = safeEventBrandLogoUrl(branding.logo);
  const safe = { attendeeName: escapeHtml(attendeeName || 'there'), eventTitle: escapeHtml(eventTitle), ticketCode: escapeHtml(ticketCode), ticketTier: escapeHtml(ticketTier || 'General Admission'), eventDate: escapeHtml(eventDate || 'To be confirmed'), venue: escapeHtml(venue || 'Venue to be confirmed'), qrCodeUrl: escapeHtml(qrCodeUrl), receiptUrl: escapeHtml(receiptUrl || 'Available in your account'), accessUrl: escapeHtml(ticketAccessUrl || process.env.NEXT_PUBLIC_BASE_URL || 'https://nexaafriqa.com') };
  safe.brandName = escapeHtml(branding.name);
  safe.brandLogo = brandLogo ? escapeHtml(brandLogo) : null;
  return `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827;">
      <div style="background:#111827;color:#fff;padding:24px 28px;border-radius:16px 16px 0 0;">
        <div style="margin:0 0 14px;">${safe.brandLogo ? `<img src="${safe.brandLogo}" alt="${safe.brandName} logo" width="56" height="56" style="display:block;object-fit:contain;background:#fff;border-radius:8px;padding:4px;margin-bottom:8px;" />` : ''}<div style="font-size:20px;font-weight:700;overflow-wrap:anywhere;">${safe.brandName}</div><div style="font-size:12px;opacity:.8;">Powered by NexaAfriqa</div></div>
        <h2 style="margin:0;font-size:26px;">${safe.eventTitle}</h2>
        <p style="margin:8px 0 0;opacity:0.8;">Your ticket is ready.</p>
      </div>
      <div style="padding:28px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 16px 16px;background:#ffffff;">
        <p style="margin:0 0 16px;color:#374151;">Hi ${safe.attendeeName},</p>
        <p style="margin:0 0 20px;line-height:1.6;color:#4b5563;">Your ticket for <strong>${safe.eventTitle}</strong> has been issued successfully. ${guestCheckout ? "Keep this email as your ticket, or return to the guest ticket page in the browser used for checkout." : "Please keep this email or download the QR ticket in your account."}</p>

        <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:20px;">
          <div style="flex:1;min-width:180px;padding:16px;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#6b7280;margin-bottom:8px;">Ticket</div>
            <div style="font-weight:700;font-size:18px;">${safe.ticketCode}</div>
          </div>
          <div style="flex:1;min-width:180px;padding:16px;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#6b7280;margin-bottom:8px;">Tier</div>
            <div style="font-weight:700;font-size:18px;">${safe.ticketTier}</div>
          </div>
        </div>

        <div style="margin-bottom:20px;padding:16px;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb;">
          <p style="margin:0 0 8px;color:#374151;"><strong>Event:</strong> ${safe.eventTitle}</p>
          <p style="margin:0 0 8px;color:#374151;"><strong>Date:</strong> ${safe.eventDate}</p>
          <p style="margin:0 0 8px;color:#374151;"><strong>Venue:</strong> ${safe.venue}</p>
          <p style="margin:0;color:#374151;"><strong>Receipt:</strong> ${safe.receiptUrl}</p>
        </div>

        ${qrCodeUrl ? `<div style="margin:20px 0;text-align:center;"><img src="${safe.qrCodeUrl}" alt="Ticket QR code" style="width:180px;height:180px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;padding:8px;" /></div>` : ''}

        <div style="margin-top:24px;text-align:center;">
          <a href="${safe.accessUrl}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;">Open my tickets</a>
        </div>
      </div>
    </div>
  `;
}

export async function sendTicketEmail({ to, attendeeName, eventTitle, ticketCode, ticketTier, eventDate, venue, qrCodeUrl, receiptUrl, ticketAccessUrl, guestCheckout, event }) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://nexaafriqa.com';
  const hostedQrCodeUrl = qrCodeUrl && ticketCode
    ? `${baseUrl}/api/tickets/qr/${encodeURIComponent(ticketCode)}`
    : qrCodeUrl;
  const accessUrl = ticketAccessUrl || (guestCheckout ? `${baseUrl}/guest/tickets` : `${baseUrl}/access?ticket=${encodeURIComponent(ticketCode)}`);
  const branding = resolveEventBranding(event);
  const html = buildTicketEmailHtml({ attendeeName, eventTitle, ticketCode, ticketTier, eventDate, venue, qrCodeUrl: hostedQrCodeUrl, receiptUrl, ticketAccessUrl: accessUrl, guestCheckout, event, branding });

  if (!to) return { queued: false, reason: 'missing-recipient' };

  if (!process.env.RESEND_API_KEY || process.env.NODE_ENV === 'test') {
    return { queued: true, provider: 'stub', messageId: `stub-${randomUUID()}`, html };
  }

  const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.TICKET_EMAIL_FROM || 'NexaAfriqa Tickets <tickets@nexafriqa.com>', to: [to], subject: `${branding.name}: your ticket for ${eventTitle}`, html }), signal: AbortSignal.timeout(10_000) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Ticket email delivery failed: ${payload.message || response.status}`);
  return { queued: true, provider: 'resend', messageId: payload.id, html };
}

export function buildGroupBundleTicketEmailHtml({ attendeeName, eventTitle, eventDate, venue, bundleGroups, ticketAccessUrl, event, branding: suppliedBranding }) {
  const branding = suppliedBranding || resolveEventBranding(event);
  const safeBrand = escapeHtml(branding.name);
  const brandLogo = safeEventBrandLogoUrl(branding.logo);
  const safeName = escapeHtml(attendeeName || "there");
  const safeEvent = escapeHtml(eventTitle || "Event ticket");
  const safeDate = escapeHtml(eventDate || "To be confirmed");
  const safeVenue = escapeHtml(venue || "Venue to be confirmed");
  const safeAccessUrl = escapeHtml(ticketAccessUrl || `${process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com"}/guest/tickets`);
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://nexaafriqa.com";
  const groupsHtml = bundleGroups.map((group, groupIndex) => {
    const ticketsHtml = [...group.tickets]
      .sort((left, right) => left.bundleIndex - right.bundleIndex)
      .map((ticket) => {
        const code = escapeHtml(ticket.ticketCode);
        const qrUrl = escapeHtml(`${baseUrl}/api/tickets/qr/${encodeURIComponent(ticket.ticketCode)}`);
        const label = ticket.isBundleFreePass ? `Pass ${ticket.bundleIndex}/5 - FREE` : `Pass ${ticket.bundleIndex}/5`;
        return `<div style="display:inline-block;vertical-align:top;margin:8px;padding:12px;border:1px solid #e5e7eb;border-radius:8px;text-align:center;"><p style="margin:0 0 8px;font-weight:700;">${label}</p><img src="${qrUrl}" alt="${label} QR code" style="width:140px;height:140px;" /><p style="margin:8px 0 0;font-family:monospace;">${code}</p></div>`;
      }).join("");
    return `<section style="margin:20px 0;padding:16px;border:1px solid #d1d5db;border-radius:8px;"><h3 style="margin:0 0 8px;">Group Bundle ${groupIndex + 1} of ${bundleGroups.length} - 5 passes</h3>${ticketsHtml}</section>`;
  }).join("");
  return `<div style="font-family:Arial,sans-serif;max-width:760px;margin:0 auto;color:#111827;"><div style="padding:20px;background:#111827;color:#fff;">${brandLogo ? `<img src="${escapeHtml(brandLogo)}" alt="${safeBrand} logo" width="56" height="56" style="display:block;object-fit:contain;background:#fff;border-radius:8px;padding:4px;margin-bottom:8px;" />` : ""}<div style="font-size:20px;font-weight:700;overflow-wrap:anywhere;">${safeBrand}</div><small>Powered by NexaAfriqa</small><h2 style="margin-bottom:0;">${safeEvent}</h2></div><p>Hi ${safeName}, your Buy 4 Get 1 Free passes are confirmed.</p><p><strong>Date:</strong> ${safeDate}<br /><strong>Venue:</strong> ${safeVenue}</p>${groupsHtml}<p>Each QR code is a separate entry pass. Use each code once.</p><p><a href="${safeAccessUrl}">Open my tickets</a></p></div>`;
}

export async function sendGroupBundleTicketEmail({ to, attendeeName, eventTitle, eventDate, venue, bundleGroups, ticketAccessUrl, event }) {
  if (!to) return { queued: false, reason: "missing-recipient" };
  const branding = resolveEventBranding(event);
  const html = buildGroupBundleTicketEmailHtml({ attendeeName, eventTitle, eventDate, venue, bundleGroups, ticketAccessUrl, event, branding });
  if (!process.env.RESEND_API_KEY || process.env.NODE_ENV === "test") {
    return { queued: true, provider: "stub", messageId: `stub-${randomUUID()}`, html };
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.TICKET_EMAIL_FROM || "NexaAfriqa Tickets <tickets@nexaafriqa.com>",
      to: [to],
      subject: `${branding.name}: your group passes for ${eventTitle}`,
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Group ticket email delivery failed: ${payload.message || response.status}`);
  return { queued: true, provider: "resend", messageId: payload.id, html };
}

export async function sendGuestTicketAccessEmail({ to, attendeeName, accessUrl }) {
  if (!to) return { queued: false, reason: 'missing-recipient' };
  const safeName = escapeHtml(attendeeName || 'there');
  const safeUrl = escapeHtml(accessUrl);
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827;">
      <h2>Your ticket checkout link</h2>
      <p>Hi ${safeName}, use this private link to view your ticket checkout and retrieve tickets after payment is confirmed.</p>
      <p><a href="${safeUrl}">Open your ticket checkout</a></p>
      <p>This link gives access to your ticket details. Do not forward it to anyone you do not trust.</p>
    </div>
  `;

  if (!process.env.RESEND_API_KEY || process.env.NODE_ENV === 'test') {
    return { queued: true, provider: 'stub', messageId: `stub-${randomUUID()}`, html };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.TICKET_EMAIL_FROM || 'NexaAfriqa Tickets <tickets@nexafriqa.com>',
      to: [to],
      subject: 'Your private ticket checkout link',
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Guest ticket access email delivery failed: ${payload.message || response.status}`);
  return { queued: true, provider: 'resend', messageId: payload.id };
}
