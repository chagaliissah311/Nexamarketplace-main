export function sanitizeText(value = '') {
  const cleaned = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();

  // Avoid importing `isomorphic-dompurify` at module load time. On server
  // runtimes (like Vercel Edge or serverless) importing it can trigger a
  // dependency on `jsdom` which may not be available in production installs
  // (jsdom is a devDependency). Prefer using DOMPurify when it's already
  // present (client-side), otherwise fall back to safe string escaping.
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.DOMPurify === 'object' && typeof globalThis.DOMPurify.sanitize === 'function') {
      return globalThis.DOMPurify.sanitize(cleaned, { ALLOWED_TAGS: [] });
    }
  } catch (_) {
    // swallow and fall back to manual escaping
  }

  // Persist plain text, not HTML entities. React escapes text nodes when they
  // are rendered; encoding here causes apostrophes to appear as `&#39;`.
  return cleaned.replace(/[<>]/g, '');
}

export function decodeStoredText(value = '') {
  const entities = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&#x27;': "'",
  };
  let decoded = String(value);
  for (let pass = 0; pass < 2; pass += 1) {
    decoded = decoded.replace(/&(amp|lt|gt|quot|#39|#x27);/gi, (entity) => entities[entity.toLowerCase()] || entity);
  }
  return decoded;
}

const ERROR_PATTERNS = [
  { patterns: ['prisma', 'unique constraint', 'foreign key', 'postgresql', 'table', 'column', 'relation', 'enum'], replacement: 'Database operation failed' },
  { patterns: ['file', 'upload', 'imagekit', 'watermark', 'pdf'], replacement: 'File operation failed' },
  { patterns: ['fetch', 'econnrefused', 'timeout', 'network', 'socket hang up'], replacement: 'External service unavailable' },
  { patterns: ['password', 'secret', 'token', 'api_key', 'authorization', 'credential'], replacement: 'Authentication error' },
  { patterns: ['enqueue', 'queue', 'job'], replacement: 'Job processing failed' },
  { patterns: ['circuit breaker', 'pool', 'database connection'], replacement: 'Service temporarily unavailable' },
];

export function sanitizeErrorMessage(error, fallback = 'Internal Server Error') {
  if (!error) return fallback;

  const message = String(error?.message || error).toLowerCase();

  if (message.includes('unauthorized') || message.includes('forbidden')) {
    return String(error?.message || fallback);
  }

  if (message.includes('validation') || message.includes('required') || message.includes('invalid')) {
    return String(error?.message || fallback);
  }

  if (message.includes('rate limit')) {
    return String(error?.message || fallback);
  }

  for (const entry of ERROR_PATTERNS) {
    if (entry.patterns.some((pattern) => message.includes(pattern))) {
      return entry.replacement;
    }
  }

  return fallback;
}

export function sanitizeErrorResponse(error, fallback = 'Internal Server Error') {
  const message = sanitizeErrorMessage(error, fallback);
  return { error: message };
}
