import { sanitizeText } from "@/lib/sanitize";
import { findComments, insertComment } from "./community.repository.js";
export function listComments({ targetType = "CREATOR", targetId, limit = 30 }) { const type = String(targetType).slice(0, 40); const id = String(targetId || "").slice(0, 128); return findComments(id ? { targetType: type, targetId: id } : {}, Math.min(100, Math.max(1, Number(limit) || 30))); }
export function createComment(userId, data) { const targetType = String(data?.targetType || "CREATOR").slice(0, 40); const targetId = String(data?.targetId || "").trim().slice(0, 128); const body = sanitizeText(String(data?.body || "")).trim().slice(0, 2000); if (!targetId || !body) throw new Error("COMMENT_REQUIRED"); return insertComment({ userId, targetType, targetId, body }); }
