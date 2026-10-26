import prisma from "@/lib/prisma";
import {
  chooseAmbassadorAttribution,
  isSelfReferral,
  normalizeAmbassadorCode,
  verifyAmbassadorReferral,
} from "@/lib/ambassadorAttribution";

async function findEventAmbassador(eventId, code, codeField) {
  const normalizedCode = normalizeAmbassadorCode(code);
  if (!normalizedCode) return null;

  return prisma.ambassador.findFirst({
    where: {
      status: "ACTIVE",
      [codeField]: normalizedCode,
      eventAssignments: { some: { eventId, status: "ACTIVE" } },
    },
    select: {
      id: true,
      userId: true,
      commissionRate: true,
      referralCode: true,
      user: { select: { email: true, phoneNumber: true } },
      eventAssignments: {
        where: { eventId, status: "ACTIVE" },
        select: { commissionRate: true },
        take: 1,
      },
    },
  });
}

function isEligibleForBuyer(ambassador, buyer) {
  if (!ambassador) return false;
  return !isSelfReferral({
    ambassadorUserId: ambassador.userId,
    ambassadorEmail: ambassador.user.email,
    ambassadorPhone: ambassador.user.phoneNumber,
    buyerUserId: buyer.userId,
    buyerEmails: [buyer.email, ...(buyer.attendeeEmails || [])],
    buyerPhones: [buyer.phoneNumber, buyer.paymentPhone, ...(buyer.attendeePhones || [])],
  });
}

function toCandidate(ambassador, eligible, codeUsed) {
  if (!ambassador) return null;
  return {
    eligible,
    ambassadorId: ambassador.id,
    referralCode: codeUsed,
    commissionRate: Number(ambassador.eventAssignments[0]?.commissionRate ?? ambassador.commissionRate),
  };
}

export async function findActiveReferralAssignment({ eventSlug, referralCode }) {
  const code = normalizeAmbassadorCode(referralCode);
  if (!code) return null;

  return prisma.eventAmbassador.findFirst({
    where: {
      status: "ACTIVE",
      event: { is: { slug: eventSlug, status: "PUBLISHED", ticketingEnabled: true } },
      ambassador: { is: { referralCode: code, status: "ACTIVE" } },
    },
    select: {
      eventId: true,
      ambassadorId: true,
    },
  });
}

export async function recordReferralClick({ ambassadorId, eventId, ipHash, userAgentHash }) {
  return prisma.referralClick.create({
    data: { ambassadorId, eventId, ipHash, userAgentHash },
  });
}

export async function validateAmbassadorPromoCode({ eventId, code, buyer }) {
  const ambassador = await findEventAmbassador(eventId, code, "promoCode");
  if (!isEligibleForBuyer(ambassador, buyer)) return { valid: false };

  const event = await prisma.event.findFirst({
    where: { id: eventId, status: "PUBLISHED", ticketingEnabled: true },
    select: { ambassadorDiscountRate: true },
  });
  if (!event) return { valid: false };

  return { valid: true, discountPercent: Number(event.ambassadorDiscountRate) };
}

export async function resolveAmbassadorAttribution({
  eventId,
  promoCode,
  referralTokens = [],
  buyer,
  discountPercent = 0,
}) {
  const tokens = Array.isArray(referralTokens) ? referralTokens : [referralTokens];
  let token = null;
  for (const candidate of tokens) {
    if (!candidate) continue;
    const verified = verifyAmbassadorReferral(candidate);
    if (verified?.eventId === eventId) {
      token = verified;
      break;
    }
  }
  const tokenCode = token?.code || null;
  const normalizedPromoCode = normalizeAmbassadorCode(promoCode);

  const [promoAmbassador, linkAmbassador] = await Promise.all([
    normalizedPromoCode
      ? findEventAmbassador(eventId, normalizedPromoCode, "promoCode")
      : null,
    tokenCode
      ? findEventAmbassador(eventId, tokenCode, "referralCode")
      : null,
  ]);

  const promoCandidate = toCandidate(
    promoAmbassador,
    isEligibleForBuyer(promoAmbassador, buyer),
    normalizedPromoCode,
  );
  const linkCandidate = toCandidate(
    linkAmbassador,
    isEligibleForBuyer(linkAmbassador, buyer),
    tokenCode,
  );
  const selected = chooseAmbassadorAttribution({ promoCandidate, linkCandidate });
  if (!selected) return null;

  return {
    ambassadorId: selected.ambassadorId,
    referralCode: selected.referralCode,
    source: selected.source,
    commissionRate: selected.commissionRate,
    discountPercent: selected.source === "PROMO_CODE" ? discountPercent : 0,
  };
}
