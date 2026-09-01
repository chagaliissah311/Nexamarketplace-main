export function formatCategoryLabel(value, fallback = 'Marketplace') {
  if (!value || typeof value !== 'string') return fallback

  const normalized = value.trim().replace(/[_-]+/g, ' ')
  if (!normalized) return fallback

  return normalized
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .replace(/\s+/g, ' ')
    .trim()
}

export function formatPrice(value, fallback = 'Price on request') {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return fallback
  }

  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) return fallback

  return `KSh ${numericValue.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`
}
