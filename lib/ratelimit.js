const rateLimitMap = new Map();

export function checkRateLimit(key, maxRequests = 10, windowMs = 60000) {
    const now = Date.now();
    const record = rateLimitMap.get(key) || { count: 0, resetAt: now + windowMs };

    if (now > record.resetAt) {
        record.count = 0;
        record.resetAt = now + windowMs;
    }

    record.count += 1;
    rateLimitMap.set(key, record);

    return {
        allowed: record.count <= maxRequests,
        remaining: Math.max(0, maxRequests - record.count),
        resetAt: record.resetAt
    };
}

// Cleanup old entries periodically
setInterval(() => {
    const now = Date.now();
    for (const [key, record] of rateLimitMap.entries()) {
        if (now > record.resetAt + 60000) {
            rateLimitMap.delete(key);
        }
    }
}, 300000); // Cleanup every 5 minutes