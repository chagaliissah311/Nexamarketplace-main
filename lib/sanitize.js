import DOMPurify from 'isomorphic-dompurify';

export function sanitizeText(value = '') {
  const cleaned = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();

  if (typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(cleaned, { ALLOWED_TAGS: [] });
  }

  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 🔐 Sanitize error messages before sending to clients
 * Prevents information disclosure of internal implementation details
 * @param {Error} error - The error object
 * @param {string} fallback - Fallback message if error is not recognized
 * @returns {string} Safe error message for client
 */
export function sanitizeErrorMessage(error, fallback = 'Internal Server Error') {
  if (!error) return fallback;

  const message = String(error?.message || error).toLowerCase();

  // Prisma/Database errors - hide implementation details
  if (
    message.includes('prisma') ||
    message.includes('unique constraint') ||
    message.includes('foreign key') ||
    message.includes('postgresql') ||
    message.includes('table') ||
    message.includes('column')
  ) {
    return 'Database operation failed';
  }

  // Authentication/Authorization errors - safe to expose
  if (message.includes('unauthorized') || message.includes('forbidden')) {
    return String(error?.message || fallback);
  }

  // Validation errors - safe to expose
  if (message.includes('validation') || message.includes('required') || message.includes('invalid')) {
    return String(error?.message || fallback);
  }

  // File/Upload errors
  if (message.includes('file') || message.includes('upload') || message.includes('imagekit')) {
    return 'File operation failed';
  }

  // API/Network errors
  if (message.includes('fetch') || message.includes('econnrefused') || message.includes('timeout')) {
    return 'External service unavailable';
  }

  // Rate limiting errors - safe
  if (message.includes('rate limit')) {
    return String(error?.message || fallback);
  }

  // Default: hide error details for unknown errors
  return fallback;
}
