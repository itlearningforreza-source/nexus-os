const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const IPV6_RE = /^(?:[0-9a-fA-F]{1,4}:){1,7}[0-9a-fA-F]{1,4}$/;

function isIp(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  return IPV4_RE.test(v) || IPV6_RE.test(v);
}

/**
 * Best-effort client IP.
 *
 * TRUST_PROXY=true (behind a reverse proxy): reads X-Forwarded-For / X-Real-IP,
 * validates each hop syntactically, returns the first valid address.
 * TRUST_PROXY unset: returns the socket peer when the runtime exposes it
 * (Node route handlers), or "edge" in runtimes without a socket handle.
 */
export function clientIp(req: Request): string {
  const trustProxy = process.env.TRUST_PROXY === "true";
  if (trustProxy) {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) {
      for (const hop of forwarded.split(",").map((s) => s.trim()).filter(Boolean)) {
        if (isIp(hop)) return hop;
      }
    }
    const real = req.headers.get("x-real-ip")?.trim();
    if (real && isIp(real)) return real;
  }
  const anyReq = req as unknown as { socket?: { remoteAddress?: string | null } };
  const peer = anyReq.socket?.remoteAddress;
  if (peer && isIp(peer)) return peer;
  return "edge";
}
