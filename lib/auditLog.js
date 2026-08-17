import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ module: "auditLog" });

export async function createAuditLog({
  userId,
  entityType,
  entityId,
  action,
  details = {},
  ipAddress,
  userAgent,
}) {
  try {
    const sanitizedDetails = {
      ...details,
      ...(ipAddress ? { ipAddress } : {}),
      ...(userAgent ? { userAgent } : {}),
    };

    await prisma.auditLog.create({
      data: {
        userId: userId || null,
        entityType,
        entityId: entityId || "unknown",
        action,
        details: sanitizedDetails,
      },
    });

    log.info({ userId, entityType, entityId, action }, "Audit log created");
    return true;
  } catch (error) {
    log.error({ err: error, entityType, entityId, action }, "Failed to create audit log");
    return false;
  }
}

export async function getAuditLogs({ userId, entityType, entityId, action, page = 1, limit = 50 } = {}) {
  const where = {};
  if (userId) where.userId = userId;
  if (entityType) where.entityType = entityType;
  if (entityId && entityId !== "unknown") where.entityId = entityId;
  if (action) where.action = action;

  const skip = (page - 1) * limit;
  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit }),
    prisma.auditLog.count({ where }),
  ]);
  return { logs, total, page, limit };
}

const auditLog = {
  createAuditLog,
  getAuditLogs,
};

export default auditLog;
