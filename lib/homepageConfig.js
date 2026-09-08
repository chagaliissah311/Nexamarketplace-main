function isDataImageUrl(value) {
  return typeof value === 'string' && value.startsWith('data:image');
}

function stripDataImageUrl(value, fallback = '') {
  if (isDataImageUrl(value)) return fallback;
  return value;
}

export function sanitizeHomepageConfig(config) {
  if (!config || typeof config !== 'object') return config;

  const cloned = structuredClone(config);

  const sanitizeEntry = (entry) => {
    if (!entry || typeof entry !== 'object') return entry;

    if (Array.isArray(entry)) {
      return entry.map(sanitizeEntry);
    }

    const sanitized = { ...entry };

    for (const [key, value] of Object.entries(sanitized)) {
      if (typeof value === 'string') {
        if (key === 'image') {
          sanitized[key] = stripDataImageUrl(value, '/placeholder.png');
        } else if (key === 'imageUrl' || key === 'src' || key.endsWith('Image')) {
          sanitized[key] = stripDataImageUrl(value);
        }
      } else if (value && typeof value === 'object') {
        sanitized[key] = sanitizeEntry(value);
      }
    }

    return sanitized;
  };

  return sanitizeEntry(cloned);
}
