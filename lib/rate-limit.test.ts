import { afterEach, describe, expect, it } from "vitest";
import { _resetMemoryRateLimit, _setRateLimitStore, rateLimit, type RateLimitStore } from "./rate-limit";

describe("rate limiter", () => {
  afterEach(() => {
    _setRateLimitStore(null);
    _resetMemoryRateLimit();
    delete process.env.REDIS_URL;
  });

  it("blocks the 11th call in the same window", async () => {
    for (let i = 0; i < 10; i++) {
      const result = await rateLimit("10.0.0.1", { limit: 10, windowMs: 60_000, key: "login", fail: "closed" });
      expect(result.allowed).toBe(true);
    }
    const blocked = await rateLimit("10.0.0.1", { limit: 10, windowMs: 60_000, key: "login", fail: "closed" });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("fails closed when the shared store is unavailable", async () => {
    const broken: RateLimitStore = {
      async consume() {
        throw new Error("redis down");
      },
    };
    _setRateLimitStore(broken);
    const result = await rateLimit("10.0.0.2", { limit: 10, windowMs: 60_000, key: "login", fail: "closed" });
    expect(result.allowed).toBe(false);
    expect(result.degraded).toBe(true);
  });

  it("fails open only when the caller marks the route as fail-open", async () => {
    const broken: RateLimitStore = {
      async consume() {
        throw new Error("redis down");
      },
    };
    _setRateLimitStore(broken);
    const result = await rateLimit("10.0.0.3", { limit: 10, windowMs: 60_000, key: "search", fail: "open" });
    expect(result.allowed).toBe(true);
    expect(result.degraded).toBe(true);
  });
});
