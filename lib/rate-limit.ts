import net from "net";
import tls from "tls";

export type FailPolicy = "open" | "closed";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  degraded?: boolean;
}

export interface RateLimitStore {
  consume(_key: string, _limit: number, _windowMs: number): Promise<{ allowed: boolean; retryAfterMs: number }>;
}

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 20_000;

export const memoryRateLimitStore: RateLimitStore = {
  async consume(key, limit, windowMs) {
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      return { allowed: false, retryAfterMs: Math.max(0, windowMs - (now - recent[0])) };
    }
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > MAX_BUCKETS) buckets.clear();
    return { allowed: true, retryAfterMs: 0 };
  },
};

let storeOverride: RateLimitStore | null = null;

export function _setRateLimitStore(store: RateLimitStore | null) {
  storeOverride = store;
}

export function _resetMemoryRateLimit() {
  buckets.clear();
}

function redisUrl(): URL | null {
  const raw = process.env.REDIS_URL;
  if (!raw) return null;
  return new URL(raw);
}

function encodeCommand(args: string[]): Buffer {
  const parts = [`*${args.length}\r\n`];
  for (const arg of args) {
    const bytes = Buffer.from(arg);
    parts.push(`$${bytes.length}\r\n`);
    parts.push(arg);
    parts.push("\r\n");
  }
  return Buffer.from(parts.join(""));
}

function readRedisReply(socket: net.Socket): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0);
    const onData = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      try {
        const parsed = parseReply(buffer, 0);
        if (parsed) {
          socket.off("data", onData);
          resolve(parsed.value);
        }
      } catch (error) {
        socket.off("data", onData);
        reject(error);
      }
    };
    socket.on("data", onData);
    socket.once("error", reject);
  });
}

function parseReply(buffer: Buffer, offset: number): { value: unknown; next: number } | null {
  if (offset >= buffer.length) return null;
  const prefix = String.fromCharCode(buffer[offset]);
  const lineEnd = buffer.indexOf("\r\n", offset);
  if (lineEnd < 0) return null;
  const line = buffer.toString("utf8", offset + 1, lineEnd);
  if (prefix === "+") return { value: line, next: lineEnd + 2 };
  if (prefix === "-") throw new Error(line);
  if (prefix === ":") return { value: Number(line), next: lineEnd + 2 };
  if (prefix === "$") {
    const length = Number(line);
    if (length < 0) return { value: null, next: lineEnd + 2 };
    const start = lineEnd + 2;
    const end = start + length;
    if (buffer.length < end + 2) return null;
    return { value: buffer.toString("utf8", start, end), next: end + 2 };
  }
  if (prefix === "*") {
    const count = Number(line);
    let cursor = lineEnd + 2;
    const values: unknown[] = [];
    for (let i = 0; i < count; i++) {
      const item = parseReply(buffer, cursor);
      if (!item) return null;
      values.push(item.value);
      cursor = item.next;
    }
    return { value: values, next: cursor };
  }
  throw new Error("Unrecognized Redis reply");
}

const SLIDING_WINDOW = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= tonumber(limit) then
  return {0, window}
end
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)
return {1, 0}
`;

async function redisEval(key: string, limit: number, windowMs: number): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const url = redisUrl();
  if (!url) throw new Error("REDIS_URL is not set");
  const secure = url.protocol === "rediss:";
  const socket = secure
    ? tls.connect({ host: url.hostname, port: Number(url.port || 6379), servername: url.hostname })
    : net.connect({ host: url.hostname, port: Number(url.port || 6379) });
  await new Promise<void>((resolve, reject) => {
    socket.once("ready", () => resolve());
    socket.once("error", reject);
  });
  try {
    if (url.password) {
      socket.write(encodeCommand(["AUTH", decodeURIComponent(url.password)]));
      await readRedisReply(socket);
    }
    const member = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    socket.write(encodeCommand(["EVAL", SLIDING_WINDOW, "1", key, String(Date.now()), String(windowMs), String(limit), member]));
    const reply = await readRedisReply(socket);
    const [allowed, retry] = Array.isArray(reply) ? reply : [0, windowMs];
    return { allowed: Number(allowed) === 1, retryAfterMs: Number(retry) || 0 };
  } finally {
    socket.end();
  }
}

export const redisRateLimitStore: RateLimitStore = {
  consume(key, limit, windowMs) {
    return redisEval(key, limit, windowMs);
  },
};

function activeStore(): RateLimitStore {
  if (storeOverride) return storeOverride;
  if (process.env.REDIS_URL) return redisRateLimitStore;
  return memoryRateLimitStore;
}

export async function rateLimit(
  subject: string,
  opts?: { limit?: number; windowMs?: number; key?: string; fail?: FailPolicy }
): Promise<RateLimitResult> {
  const limit = opts?.limit ?? 10;
  const windowMs = opts?.windowMs ?? 60_000;
  const fail: FailPolicy = opts?.fail ?? "closed";
  const key = `${opts?.key || "default"}:${subject || "unknown"}`;
  try {
    return await activeStore().consume(key, limit, windowMs);
  } catch {
    if (fail === "closed") return { allowed: false, retryAfterMs: windowMs, degraded: true };
    return { allowed: true, retryAfterMs: 0, degraded: true };
  }
}

export function _rateLimitStats() {
  let active = 0;
  const now = Date.now();
  buckets.forEach((times) => {
    active += times.filter((t) => now - t < 60_000).length;
  });
  return { buckets: buckets.size, active, shared: Boolean(process.env.REDIS_URL) };
}
