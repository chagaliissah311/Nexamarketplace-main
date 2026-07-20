const DEFAULT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

export function validateUploadFile(file, { allowedTypes = DEFAULT_IMAGE_TYPES, maxSizeBytes = 10 * 1024 * 1024, fieldName = "file" } = {}) {
  if (!(file instanceof File)) {
    return { ok: false, error: `${fieldName} is required` };
  }

  const fileType = file.type || "application/octet-stream";
  const normalizedTypes = Array.isArray(allowedTypes) ? allowedTypes : [allowedTypes];
  const allowedTypeSet = new Set(normalizedTypes);

  if (!allowedTypeSet.has(fileType)) {
    return {
      ok: false,
      error: `Unsupported file type for ${fieldName}. Allowed types: ${normalizedTypes.join(", ")}`,
    };
  }

  if ((file.size || 0) > maxSizeBytes) {
    return {
      ok: false,
      error: `${fieldName} exceeds the maximum size of ${Math.round(maxSizeBytes / (1024 * 1024))}MB`,
    };
  }

  return { ok: true };
}

export function getUploadLimits({ maxSizeBytes = 10 * 1024 * 1024, fieldName = "file" } = {}) {
  return {
    maxSizeBytes,
    maxSizeLabel: `${Math.round(maxSizeBytes / (1024 * 1024))}MB`,
    fieldName,
  };
}
