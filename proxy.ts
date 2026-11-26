import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * CSRF guard: browsers always send Origin on state-changing requests.
 * If Origin is present and points somewhere other than this host, reject.
 * Non-browser clients (curl, scripts, native apps) send no Origin -> allowed.
 * Can be disabled via CSRF_ENABLED=false.
 */
function csrfGuard(request: NextRequest): Response | null {
  if (process.env.CSRF_ENABLED === "false") return null;
  if (!STATE_CHANGING_METHODS.has(request.method)) return null;
  const origin = request.headers.get("origin");
  if (!origin) return null;
  try {
    const originSite = new URL(origin).origin;
    if (originSite !== new URL(request.url).origin) {
      return NextResponse.json({ error: "CSRF: Origin mismatch" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "CSRF: Invalid origin" }, { status: 403 });
  }
  return null;
}

export function middleware(request: NextRequest) {
  const csrfResponse = csrfGuard(request);
  if (csrfResponse) return csrfResponse;
  const response = NextResponse.next();

  // Correlation headers: every response carries a request ID for traces/logs.
  // Edge runtime: use the global Web Crypto API (no node:crypto import).
  const requestId =
    globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36);
  response.headers.set("x-request-id", requestId);
  response.headers.set("x-trace-id", requestId);

  // Add security headers
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  
  // Content-Security-Policy: Restrict sources for scripts, styles, fonts, images, connections
  // Allow inline styles for Tailwind/React, but restrict scripts to self
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // 'unsafe-eval' needed for Recharts, 'unsafe-inline' for Next.js inline scripts
    "style-src 'self' 'unsafe-inline'", // Tailwind uses inline styles
    "img-src 'self' data: blob:", // Allow data URIs and blob images
    "font-src 'self' data:",
    "connect-src 'self'", // API calls to same origin
    "frame-ancestors 'none'", // Prevent clickjacking
    "form-action 'self'", // Forms only to same origin
    "base-uri 'self'",
    "object-src 'none'", // No plugins
  ].join("; ");
  
  response.headers.set("Content-Security-Policy", csp);
  
  // Permissions-Policy: Restrict browser features
  const permissionsPolicy = [
    "accelerometer=()",
    "camera=()",
    "geolocation=()",
    "gyroscope=()",
    "magnetometer=()",
    "microphone=()",
    "payment=()",
    "usb=()",
    "interest-cohort=()",
  ].join(", ");
  
  response.headers.set("Permissions-Policy", permissionsPolicy);

  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
