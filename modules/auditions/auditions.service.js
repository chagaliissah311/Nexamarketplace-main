import prisma from "@/lib/prisma";
import { createOrganizerEvent, deleteOrganizerEvent } from "@/modules/entertainment";

const clean = (value, max = 500) => value == null ? null : String(value).trim().slice(0, max) || null;

function dateValue(value, field) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw new Error(`INVALID_${field.toUpperCase()}`);
  return date;
}

async function findOwnedEvent(userId, eventId) {
  return prisma.event.findFirst({
    where: { id: eventId, store: { userId, status: "approved" } },
    select: { id: true, storeId: true, startsAt: true },
  });
}

export async function updateAuditionSettings(userId, eventId, input) {
  const event = await findOwnedEvent(userId, clean(eventId, 100));
  if (!event) throw new Error("EVENT_FORBIDDEN");
  const applicationOpenAt = input.applicationOpenAt ? dateValue(input.applicationOpenAt, "application_open") : null;
  const applicationCloseAt = input.applicationCloseAt ? dateValue(input.applicationCloseAt, "application_close") : null;
  if (applicationOpenAt && applicationCloseAt && applicationCloseAt <= applicationOpenAt) throw new Error("INVALID_APPLICATION_WINDOW");
  const status = ["OPEN", "CLOSED"].includes(String(input.status || "").toUpperCase()) ? String(input.status).toUpperCase() : "OPEN";
  return prisma.audition.update({ where: { eventId: event.id }, data: { applicationOpenAt, applicationCloseAt, status } });
}

export function getPublicAudition(eventId) {
  return prisma.audition.findUnique({
    where: { eventId },
    select: {
      id: true,
      eventId: true,
      callingLabel: true,
      applicationOpenAt: true,
      applicationCloseAt: true,
      auditionDate: true,
      auditionVenue: true,
      maxApplicants: true,
      status: true,
      slots: {
        where: { status: "OPEN" },
        orderBy: { startsAt: "asc" },
        select: { id: true, startsAt: true, endsAt: true, capacity: true, bookedCount: true, venue: true },
      },
    },
  });
}

export async function createAuditionSchedule(userId, input) {
  const rawSlots = Array.isArray(input.slots) ? input.slots.slice(0, 100) : [];
  if (!rawSlots.length) throw new Error("AUDITION_SLOTS_REQUIRED");
  const slots = rawSlots.map((slot) => {
    const startsAt = dateValue(slot.startsAt, "slot_start");
    const endsAt = dateValue(slot.endsAt, "slot_end");
    const capacity = Number(slot.capacity);
    if (endsAt <= startsAt || !Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw new Error("INVALID_AUDITION_SLOT");
    return { startsAt, endsAt, capacity, venue: clean(slot.venue, 500) };
  });
  const applicationOpenAt = input.applicationOpenAt ? dateValue(input.applicationOpenAt, "application_open") : null;
  const applicationCloseAt = input.applicationCloseAt ? dateValue(input.applicationCloseAt, "application_close") : null;
  if (applicationOpenAt && applicationCloseAt && applicationCloseAt <= applicationOpenAt) throw new Error("INVALID_APPLICATION_WINDOW");

  let eventId = clean(input.eventId, 100);
  let createdEvent = null;
  if (input.createEvent) {
    const title = clean(input.title, 160);
    const description = clean(input.description, 10000);
    const venue = clean(input.venue, 500);
    const startsAt = slots.reduce((earliest, slot) => slot.startsAt < earliest ? slot.startsAt : earliest, slots[0].startsAt);
    if (!title || !description || !venue || startsAt <= new Date()) throw new Error("INVALID_AUDITION_EVENT");
    const capacity = Math.max(1, (Array.isArray(input.slots) ? input.slots : []).reduce((sum, slot) => sum + (Number(slot.capacity) || 0), 0));
    try {
      const result = await createOrganizerEvent(userId, {
        title,
        description,
        venue,
        startsAt,
        endsAt: input.endsAt || null,
        category: "LIVE_ENTERTAINMENT",
        heroImage: clean(input.heroImage, 2000),
        supportEmail: clean(input.supportEmail, 320),
        price: 0,
        capacity,
        tierName: "Audition registration",
        tierDescription: "Free performer audition registration",
        tierBenefits: ["Scheduled audition time"],
        saleEndsAt: input.applicationCloseAt || startsAt,
        publishNow: true,
      });
      createdEvent = result.event;
      eventId = result.event.id;
    } catch (error) {
      throw error;
    }
  }
  const event = await findOwnedEvent(userId, eventId);
  if (!event) throw new Error("EVENT_FORBIDDEN");

  try {
    const audition = await prisma.$transaction(async (tx) => {
      const existing = await tx.audition.findUnique({ where: { eventId }, select: { id: true } });
      if (existing) throw new Error("AUDITION_EXISTS");
      return tx.audition.create({
        data: {
          eventId,
          callingLabel: clean(input.callingLabel, 160),
          applicationOpenAt,
          applicationCloseAt,
          auditionDate: slots[0].startsAt,
          auditionVenue: clean(input.auditionVenue || input.venue, 500),
          maxApplicants: input.maxApplicants == null || input.maxApplicants === "" ? null : Number(input.maxApplicants),
          status: "OPEN",
          slots: { create: slots },
        },
        include: { slots: { orderBy: { startsAt: "asc" } } },
      });
    });
    return { audition, event: createdEvent };
  } catch (error) {
    if (createdEvent?.id) await deleteOrganizerEvent(userId, createdEvent.id).catch(() => null);
    throw error;
  }
}

export async function applyToAudition(input, userId = null) {
  const slotId = clean(input.slotId, 100);
  const applicantName = clean(input.applicantName, 160);
  const applicantEmail = clean(input.applicantEmail, 320)?.toLowerCase();
  if (!slotId || !applicantName || !applicantEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicantEmail)) throw new Error("INVALID_APPLICATION_DETAILS");
  const videoUrl = clean(input.videoUrl, 2000);
  if (videoUrl && !/^r2:auditions\/videos\/[a-zA-Z0-9-]+\.(mp4|webm|mov)$/i.test(videoUrl)) throw new Error("INVALID_APPLICATION_VIDEO");

  return prisma.$transaction(async (tx) => {
    const slot = await tx.auditionSlot.findUnique({
      where: { id: slotId },
      include: { audition: { select: { id: true, eventId: true, status: true, applicationOpenAt: true, applicationCloseAt: true, maxApplicants: true, _count: { select: { applications: true } } } } },
    });
    if (!slot || slot.status !== "OPEN" || slot.audition.status !== "OPEN") throw new Error("AUDITION_SLOT_UNAVAILABLE");
    const now = new Date();
    if (slot.audition.applicationOpenAt && now < slot.audition.applicationOpenAt) throw new Error("APPLICATIONS_NOT_OPEN");
    if (slot.audition.applicationCloseAt && now > slot.audition.applicationCloseAt) throw new Error("APPLICATIONS_CLOSED");
    if (slot.audition.maxApplicants != null && slot.audition._count.applications >= slot.audition.maxApplicants) throw new Error("AUDITION_FULL");

    const duplicate = await tx.auditionApplication.findFirst({ where: { auditionId: slot.audition.id, applicantEmail, status: { not: "REJECTED" } }, select: { id: true } });
    if (duplicate) throw new Error("APPLICATION_ALREADY_EXISTS");

    const reserved = await tx.auditionSlot.updateMany({ where: { id: slot.id, status: "OPEN", bookedCount: { lt: slot.capacity } }, data: { bookedCount: { increment: 1 } } });
    if (reserved.count !== 1) throw new Error("AUDITION_SLOT_FULL");

    const application = await tx.auditionApplication.create({
      data: {
        auditionId: slot.audition.id,
        eventId: slot.audition.eventId,
        slotId: slot.id,
        userId,
        applicantName,
        applicantEmail,
        phone: clean(input.phone, 40),
        performanceType: clean(input.performanceType, 120),
        experienceLevel: clean(input.experienceLevel, 120),
        bio: clean(input.bio, 3000),
        videoUrl,
        songOrPiece: clean(input.songOrPiece, 300),
        notes: clean(input.notes, 2000),
      },
      select: { id: true, status: true, applicantName: true, applicantEmail: true, slotId: true, createdAt: true },
    });

    if (slot.audition.maxApplicants != null) {
      const applicationCount = await tx.auditionApplication.count({
        where: { auditionId: slot.audition.id, status: { not: "REJECTED" } },
      });
      if (applicationCount >= slot.audition.maxApplicants) {
        await tx.audition.update({ where: { id: slot.audition.id }, data: { status: "CLOSED" } });
        await tx.auditionSlot.updateMany({ where: { auditionId: slot.audition.id, status: "OPEN" }, data: { status: "CLOSED" } });
      }
    }

    return application;
  });
}

export function getMyAuditionApplications(userId, verifiedEmails = []) {
  if (!userId) throw new Error("UNAUTHORIZED");
  const emails = verifiedEmails.map((email) => email.trim().toLowerCase()).filter(Boolean);
  return prisma.auditionApplication.findMany({
    where: { OR: [{ userId }, ...(emails.length ? [{ userId: null, applicantEmail: { in: emails, mode: "insensitive" } }] : [])] },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, status: true, createdAt: true, reviewedAt: true,
      event: { select: { title: true, slug: true, venue: true, supportEmail: true } },
      audition: { select: { callingLabel: true, auditionVenue: true } },
      slot: { select: { startsAt: true, endsAt: true, venue: true } },
    },
  });
}

export function getAuditionApplications(eventId = null) {
  return prisma.auditionApplication.findMany({
    where: eventId ? { eventId } : undefined,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      eventId: true,
      applicantName: true,
      applicantEmail: true,
      phone: true,
      performanceType: true,
      experienceLevel: true,
      bio: true,
      videoUrl: true,
      status: true,
      createdAt: true,
      event: { select: { id: true, title: true } },
      slot: { select: { id: true, startsAt: true, endsAt: true, venue: true } },
    },
  });
}

export async function updateAuditionApplication(applicationId, status, reviewedByUserId) {
  const allowedStatuses = new Set(["PENDING", "SHORTLISTED", "CONFIRMED", "REJECTED"]);
  if (!allowedStatuses.has(status)) throw new Error("INVALID_APPLICATION_STATUS");

  return prisma.$transaction(async (tx) => {
    const application = await tx.auditionApplication.findUnique({ where: { id: applicationId }, select: { id: true, status: true, slotId: true } });
    if (!application) throw new Error("APPLICATION_NOT_FOUND");
    if (application.status !== "REJECTED" && status === "REJECTED" && application.slotId) {
      await tx.auditionSlot.updateMany({ where: { id: application.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
    }
    if (application.status === "REJECTED" && status !== "REJECTED" && application.slotId) {
      const slot = await tx.auditionSlot.findUnique({ where: { id: application.slotId }, select: { capacity: true, bookedCount: true, status: true } });
      if (!slot || slot.status !== "OPEN" || slot.bookedCount >= slot.capacity) throw new Error("AUDITION_SLOT_FULL");
      await tx.auditionSlot.update({ where: { id: application.slotId }, data: { bookedCount: { increment: 1 } } });
    }
    return tx.auditionApplication.update({ where: { id: application.id }, data: { status, reviewedByUserId, reviewedAt: new Date() } });
  });
}
