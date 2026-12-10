import prisma from '@/lib/prisma';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

export function parseEmailList(value) {
  if (!value) return [];
  let candidates = [];
  if (value.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      candidates = Array.isArray(parsed) ? parsed : [];
    } catch {
      candidates = [];
    }
  } else {
    candidates = value.split(',');
  }
  return [...new Set(candidates.map((email) => String(email).trim().toLowerCase()).filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))];
}

export function getAdminNotificationEmails() {
  return parseEmailList(process.env.ADMIN_NOTIFICATION_EMAILS || process.env.ADMIN_EMAIL);
}

export function getBookingEmailFrom() {
  return process.env.BOOKING_EMAIL_FROM || process.env.TICKET_EMAIL_FROM || 'NexaAfriqa <bookings@nexaafriqa.com>';
}

async function claimNotification(key, bookingType, bookingId, audience, recipient) {
  const existing = await prisma.bookingEmailNotification.findUnique({ where: { key } });
  if (existing?.status === 'SENT') return { claimed: false, reason: 'already-sent', existing };

  await prisma.bookingEmailNotification.upsert({
    where: { key },
    create: { key, bookingType, bookingId, audience, recipient, status: 'QUEUED' },
    update: {},
  });

  const staleCutoff = new Date(Date.now() - 10 * 60 * 1000);
  const claimed = await prisma.bookingEmailNotification.updateMany({
    where: {
      key,
      OR: [
        { status: 'QUEUED' },
        { status: 'FAILED' },
        { status: 'PROCESSING', updatedAt: { lt: staleCutoff } },
      ],
    },
    data: { status: 'PROCESSING', attempts: { increment: 1 } },
  });

  return { claimed: claimed.count === 1, reason: claimed.count === 1 ? null : 'already-processing' };
}

export async function sendBookingEmail({
  key,
  bookingType,
  bookingId,
  audience,
  to,
  subject,
  heading,
  details,
  actionLabel,
  actionUrl,
  qrCodeUrl,
  text,
}) {
  const recipient = String(to || '').trim().toLowerCase();
  if (!recipient) return { sent: false, skipped: true, reason: 'missing-recipient', audience };

  if (!process.env.RESEND_API_KEY) {
    return { sent: false, skipped: true, reason: 'missing-resend-api-key', audience };
  }

  const claim = await claimNotification(key, bookingType, bookingId, audience, recipient);
  if (!claim.claimed) return { sent: false, skipped: true, reason: claim.reason, audience };

  const safeHeading = escapeHtml(heading);
  const safeDetails = Array.isArray(details) ? details : [];
  const detailRows = safeDetails.map(({ label, value }) => `<tr><td style="padding:7px 12px;color:#64748b;border-bottom:1px solid #e2e8f0"><strong>${escapeHtml(label)}</strong></td><td style="padding:7px 12px;border-bottom:1px solid #e2e8f0">${escapeHtml(value)}</td></tr>`).join('');
  const action = actionUrl && actionLabel
    ? `<p style="margin-top:24px"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 18px;background:#047857;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700">${escapeHtml(actionLabel)}</a></p>`
    : '';
  const qrCode = qrCodeUrl
    ? `<div style="margin:24px 0;text-align:center"><img src="${escapeHtml(qrCodeUrl)}" alt="Your ticket QR code" width="180" height="180" style="width:180px;height:180px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;padding:8px" /></div>`
    : '';
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#111827"><h1 style="font-size:22px">${safeHeading}</h1><table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0">${detailRows}</table>${qrCode}${action}<p style="margin-top:24px;color:#64748b;font-size:13px">NexaAfriqa marketplace</p></div>`;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: getBookingEmailFrom(),
        to: [recipient],
        subject,
        html,
        text: text || `${heading}\n\n${safeDetails.map(({ label, value }) => `${label}: ${value}`).join('\n')}${actionUrl ? `\n${actionUrl}` : ''}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || `Resend returned ${response.status}`);

    await prisma.bookingEmailNotification.update({
      where: { key },
      data: { status: 'SENT', providerMessageId: payload.id || null, sentAt: new Date(), failedAt: null, error: null },
    });
    return { sent: true, provider: 'resend', id: payload.id, audience };
  } catch (error) {
    await prisma.bookingEmailNotification.update({
      where: { key },
      data: { status: 'FAILED', failedAt: new Date(), error: String(error?.message || error).slice(0, 2000) },
    }).catch(() => {});
    return { sent: false, provider: 'resend', error: String(error?.message || error).slice(0, 500), audience };
  }
}

export async function sendBookingNotifications({ bookingType, bookingId, customerEmail, customerName, vendorEmail, title, reference, typeLabel, dateLabel, amountLabel, currency, paymentStatus, customerUrl, vendorUrl, adminUrl, qrCodeUrl }) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://nexaafriqa.com';
  const details = [
    { label: 'Booking type', value: typeLabel },
    { label: 'Reference', value: reference },
    { label: 'Booking', value: title },
    { label: 'Date', value: dateLabel },
    { label: 'Amount', value: amountLabel },
    { label: 'Currency', value: currency },
    { label: 'Payment status', value: paymentStatus },
  ];
  const recipients = [];

  if (customerEmail) recipients.push({ audience: 'customer', to: customerEmail, actionLabel: 'View booking', actionUrl: customerUrl || `${baseUrl}/orders` });
  if (vendorEmail) recipients.push({ audience: 'vendor', to: vendorEmail, actionLabel: 'Open vendor dashboard', actionUrl: vendorUrl || `${baseUrl}/vendor/dashboard` });
  for (const email of getAdminNotificationEmails()) recipients.push({ audience: 'admin', to: email, actionLabel: 'Open admin dashboard', actionUrl: adminUrl || `${baseUrl}/admin/orders` });

  const results = [];
  for (const recipient of recipients) {
    results.push(await sendBookingEmail({
      key: `${bookingType}:${bookingId}:${recipient.audience}:${recipient.to.trim().toLowerCase()}`,
      bookingType,
      bookingId,
      audience: recipient.audience,
      to: recipient.to,
      subject: `${typeLabel} confirmed: ${title} (${reference})`,
      heading: recipient.audience === 'customer' ? 'Your booking is confirmed' : `New ${typeLabel.toLowerCase()} booking`,
      details,
      actionLabel: recipient.actionLabel,
      actionUrl: recipient.actionUrl,
      qrCodeUrl: recipient.audience === 'customer' ? qrCodeUrl : null,
      text: `${recipient.audience === 'customer' ? `Hi ${customerName || 'there'}, your booking is confirmed.` : `A new booking requires attention.`}\nBooking: ${title}\nReference: ${reference}\nStatus: ${paymentStatus}\n${recipient.actionUrl}${qrCodeUrl && recipient.audience === 'customer' ? '\nYour ticket QR code is included in this email.' : ''}`,
    }));
  }
  return results;
}
