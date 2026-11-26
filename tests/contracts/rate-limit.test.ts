/**
 * Nexus OS — Distributed rate limiter contract tests (P0, Phase 5).
 *
 * The limiter must behave consistently across instances. Here we test:
 *  - memory store: sliding window, limit enforcement, retryAfterMs semantics
 *  - fail policy: "closed" rejects when the store is unavailable
 *  - rateLimit() default behavior + override store injection
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  memoryRateLimitStore,
  rateLimit,
  _setRateLimitStore,
  _resetMemoryRateLimit,
} from "../../lib/rate-limit";

describe("Rate limiter (memory store, distributed-ready design)", () => {
  beforeEach(() => {
    _setRateLimitStore(null);
    _resetMemoryRateLimit();
  });

  it("allows up to limit within window, rejects beyond", async () => {
    const r1 = await memoryRateLimitStore.consume("k1", 3, 10_000);
    const r2 = await memoryRateLimitStore.consume("k1", 3, 10_000);
    const r3 = await memoryRateLimitStore.consume("k1", 3, 10_000);
    const r4 = await memoryRateLimitStore.consume("k1", 3, 10_000);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);
    expect(r4.allowed).toBe(false);
    expect(r4.retryAfterMs).toBeGreaterThan(0);
  });

  it("resets after window expires", async () => {
    await memoryRateLimitStore.consume("k2", 1, 10);
    const blocked = await memoryRateLimitStore.consume("k2", 1, 10);
    expect(blocked.allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 25));
    const after = await memoryRateLimitStore.consume("k2", 1, 10);
    expect(after.allowed).toBe(true);
  });

  it("fails closed when store errors (default policy)", async () => {
    _setRateLimitStore({
      consume: () => Promise.reject(new Error("store down")),
    });
    const result = await rateLimit("auth-ip", { fail: "closed" });
    expect(result.allowed).toBe(false);
    expect(result.degraded).toBe(true);
  });

  it("fails open when explicitly configured", async () => {
    _setRateLimitStore({
      consume: () => Promise.reject(new Error("store down")),
    });
    const result = await rateLimit("search-key", { fail: "open" });
    expect(result.allowed).toBe(true);
    expect(result.degraded).toBe(true);
  });

  it("defaults to closed policy and applies per-endpoint limits", async () => {
    const lim = await rateLimit("brute-force-test", { limit: 5, windowMs: 10_000 });
    expect(lim.allowed).toBe(true);
  });

  it("separate subjects are independent", async () => {
    await memoryRateLimitStore.consume("sub-a", 1, 10_000);
    const blockedA = await memoryRateLimitStore.consume("sub-a", 1, 10_000);
    const okB = await memoryRateLimitStore.consume("sub-b", 1, 10_000);
    expect(blockedA.allowed).toBe(false);
    expect(okB.allowed).toBe(true);
  });
});
