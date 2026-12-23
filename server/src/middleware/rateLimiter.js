/**
 * Sliding-window in-memory rate limiter.
 * Stores per-key request timestamps inside `windowMs` and evicts expired entries on check.
 */
export class SlidingWindowRateLimiter {
  constructor({ maxRequests = 5, windowMs = 10_000 } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  check(key, now = Date.now()) {
    const cutoff = now - this.windowMs;
    const timestamps = this.hits.get(key) || [];

    // Keep only timestamps strictly inside the active sliding window.
    const recent = timestamps.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      const retryAfterMs = Math.max(1, recent[0] + this.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    }

    recent.push(now);
    this.hits.set(key, recent);

    return {
      allowed: true,
      remaining: this.maxRequests - recent.length,
      retryAfterMs: 0,
    };
  }

  reset(key) {
    if (key !== undefined) {
      this.hits.delete(key);
    } else {
      this.hits.clear();
    }
  }
}

/**
 * Express middleware enforcing max 5 messages per 10 seconds per authenticated user.
 */
export function createRateLimiter({ maxRequests = 5, windowMs = 10_000 } = {}) {
  const limiter = new SlidingWindowRateLimiter({ maxRequests, windowMs });

  return function rateLimiterMiddleware(req, res, next) {
    const key = req.user?.id || req.ip || 'anonymous';
    const result = limiter.check(key, Date.now());

    if (!result.allowed) {
      const retryAfterSeconds = Math.ceil(result.retryAfterMs / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: `Rate limit exceeded: max ${maxRequests} messages per ${Math.round(windowMs / 1000)} seconds`,
        retryAfterSeconds,
      });
    }

    return next();
  };
}
