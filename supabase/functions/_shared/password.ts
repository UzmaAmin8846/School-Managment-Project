const LOWER = "abcdefghijkmnopqrstuvwxyz";   // no l
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";    // no I, O
const DIGIT = "23456789";                    // no 0, 1
const ALL = LOWER + UPPER + DIGIT;

function pick(chars: string): string {
  // Rejection sampling => no modulo bias.
  const limit = 256 - (256 % chars.length);
  const buf = new Uint8Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return chars[buf[0] % chars.length];
  }
}

export function generateTempPassword(length = 14): string {
  const out = [pick(LOWER), pick(UPPER), pick(DIGIT)];
  while (out.length < length) out.push(pick(ALL));
  for (let i = out.length - 1; i > 0; i--) { // Fisher-Yates with CSPRNG
    const r = new Uint32Array(1); crypto.getRandomValues(r);
    const j = r[0] % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}

export function passwordPolicyError(p: string): string | null {
  if (p.length < 10) return "Password must be at least 10 characters.";
  if (p.length > 72) return "Password must be at most 72 characters.";
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/[0-9]/.test(p))
    return "Password must include upper-case, lower-case and a number.";
  return null;
}
