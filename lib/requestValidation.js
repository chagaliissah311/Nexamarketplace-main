import { NextResponse } from "next/server";

export function validateJsonRequest(request, { maxBodyBytes = 64 * 1024 } = {}) {
  const contentType = request.headers.get("content-type") || "";
  const contentLength = request.headers.get("content-length");

  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      status: 415,
      error: "Content-Type must be application/json",
    };
  }

  if (contentLength && Number(contentLength) > maxBodyBytes) {
    return {
      ok: false,
      status: 413,
      error: "Request body too large",
    };
  }

  return { ok: true };
}

export function validateWebhookHeaders(headers, { maxAgeSeconds = 300 } = {}) {
  const svixId = headers.get("svix-id") || "";
  const svixTimestamp = headers.get("svix-timestamp") || "";
  const svixSignature = headers.get("svix-signature") || "";

  if (!svixId || !svixTimestamp || !svixSignature) {
    return {
      ok: false,
      status: 400,
      error: "Missing svix headers",
    };
  }

  const timestamp = Number(svixTimestamp);
  if (!Number.isFinite(timestamp)) {
    return {
      ok: false,
      status: 400,
      error: "Invalid svix timestamp",
    };
  }

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > maxAgeSeconds) {
    return {
      ok: false,
      status: 400,
      error: "Stale svix timestamp",
    };
  }

  return { ok: true };
}

export function validateRequiredFields(body, requiredFields = []) {
  const missing = requiredFields.filter((field) => {
    const value = body?.[field];
    return value === undefined || value === null || value === "";
  });
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Missing required fields: ${missing.join(", ")}` },
      { status: 400 }
    );
  }
  return null;
}

export function validateStringField(value, fieldName, options = {}) {
  const { minLength = 1, maxLength = 255, required = true } = options;
  if (value === undefined || value === null) {
    if (required) return { valid: false, error: `${fieldName} is required` };
    return { valid: true };
  }
  const str = String(value).trim();
  if (required && str.length < minLength) {
    return { valid: false, error: `${fieldName} must be at least ${minLength} characters` };
  }
  if (str.length > maxLength) {
    return { valid: false, error: `${fieldName} must be at most ${maxLength} characters` };
  }
  return { valid: true };
}

export function validateNumberField(value, fieldName, options = {}) {
  const { min, max, required = true } = options;
  if (value === undefined || value === null) {
    if (required) return { valid: false, error: `${fieldName} is required` };
    return { valid: true };
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${fieldName} must be a number` };
  }
  if (min !== undefined && num < min) {
    return { valid: false, error: `${fieldName} must be at least ${min}` };
  }
  if (max !== undefined && num > max) {
    return { valid: false, error: `${fieldName} must be at most ${max}` };
  }
  return { valid: true };
}

export function validateArrayField(value, fieldName, options = {}) {
  const { minItems = 0, maxItems = 100, required = true, itemType = "string" } = options;
  if (!Array.isArray(value)) {
    if (required) return { valid: false, error: `${fieldName} must be an array` };
    return { valid: true };
  }
  if (value.length < minItems) {
    return { valid: false, error: `${fieldName} must contain at least ${minItems} items` };
  }
  if (value.length > maxItems) {
    return { valid: false, error: `${fieldName} must contain at most ${maxItems} items` };
  }
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (itemType === "string" && typeof item !== "string") {
      return { valid: false, error: `${fieldName}[${i}] must be a string` };
    }
    if (itemType === "number" && typeof item !== "number") {
      return { valid: false, error: `${fieldName}[${i}] must be a number` };
    }
  }
  return { valid: true };
}

export function validateEnumField(value, fieldName, allowedValues = [], required = true) {
  if (value === undefined || value === null) {
    if (required) return { valid: false, error: `${fieldName} is required` };
    return { valid: true };
  }
  if (!allowedValues.includes(value)) {
    return { valid: false, error: `${fieldName} must be one of: ${allowedValues.join(", ")}` };
  }
  return { valid: true };
}

export function validateObjectId(value, fieldName) {
  if (!value || typeof value !== "string") {
    return { valid: false, error: `${fieldName} must be a valid string ID` };
  }
  const trimmed = value.trim();
  if (trimmed.length < 1) {
    return { valid: false, error: `${fieldName} is required` };
  }
  return { valid: true, value: trimmed };
}

export function sanitizeStringInput(value, options = {}) {
  const { maxLength = 255, allowHtml = false } = options;
  if (value === undefined || value === null) return "";
  let str = String(value).trim();
  if (!allowHtml) {
    str = str.replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[char] || char));
  }
  return str.slice(0, maxLength);
}
