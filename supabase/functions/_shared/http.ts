// Shared HTTP helpers: CORS, JSON responses, safe body parsing.
export function corsFor(req: Request): Record<string, string> {
  const allowed = [
    ...("http://127.0.0.1:5173,http://localhost:5173").split(","),
    "https://sma-project-five.vercel.app",
    ...(Deno.env.get("ALLOWED_ORIGINS") ?? "").split(","),
  ].map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export function json(body: unknown, status: number, req: Request, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });
}

export function preflight(req: Request): Response | null {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsFor(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, req);
  return null;
}

export async function readJson(req: Request, maxBytes = 8 * 1024): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Payload too large");
  try { return JSON.parse(text); } catch { throw new HttpError(400, "Invalid JSON"); }
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export function handleError(e: unknown, req: Request): Response {
  if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status, req);
  console.error("Unhandled error:", e instanceof Error ? e.message : "unknown"); // never log secrets/bodies
  return json({ error: "Internal error" }, 500, req);
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
