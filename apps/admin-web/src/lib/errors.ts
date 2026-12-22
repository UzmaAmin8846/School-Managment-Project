/** Turns Supabase / PostgREST / network errors into messages that are safe to show to an admin. */
interface ErrLike { code?: string; message?: string; status?: number; details?: string }

const asErr = (e: unknown): ErrLike => (typeof e === "object" && e !== null ? (e as ErrLike) : {});

export function toUserMessage(error: unknown): string {
  const e = asErr(error);
  const msg = (e.message ?? "").toLowerCase();
  if (e.code === "PGRST205" || msg.includes("could not find the table"))
    return "Database setup is incomplete. Apply the latest Supabase migration and try again.";
  if (e.code === "PGRST204" || msg.includes("could not find the column"))
    return "Database setup is out of date. Apply the latest Supabase migrations and try again.";
  if (e.code === "42501" || e.status === 403) return "You don't have permission to do that.";
  if (e.code === "PGRST301" || e.status === 401 || msg.includes("jwt expired")) return "Your session has expired. Please sign in again.";
  if (e.code === "23505") return "A record with the same unique value already exists.";
  if (e.code === "23503") return "This record is linked to other records and cannot be changed that way.";
  if (e.code === "23514") return e.message || "That value is not allowed.";   // our own DB rule messages are written for humans
  if (e.code === "23502") return "A required value is missing.";
  if (msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("network request failed"))
    return "Network problem. Check your connection and try again.";
  if (!e.code && e.message && e.message !== "Something went wrong." && e.message !== "Internal error")
    return e.message;
  return "Something went wrong. Please try again.";
}

/** Errors that will not fix themselves on retry. */
export function isPermanentError(error: unknown): boolean {
  const e = asErr(error);
  if (e.status && e.status >= 400 && e.status < 500) return true;
  return ["42501", "PGRST301", "23505", "23503", "23514", "23502", "PGRST116"].includes(e.code ?? "");
}
