import { generateTempPassword, passwordPolicyError } from "./password.ts";
Deno.test("temp passwords satisfy the policy, are unique, and avoid ambiguous characters", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const p = generateTempPassword();
    if (p.length !== 14) throw new Error("bad length " + p.length);
    if (passwordPolicyError(p) !== null) throw new Error("policy violation: " + passwordPolicyError(p));
    if (/[0O1lI]/.test(p)) throw new Error("ambiguous char");
    seen.add(p);
  }
  if (seen.size !== 2000) throw new Error("collision in 2000 samples");
});
Deno.test("policy rejects weak passwords", () => {
  for (const p of ["short1A", "alllowercase123", "ALLUPPERCASE123", "NoDigitsHereAtAll", "a".repeat(73)])
    if (passwordPolicyError(p) === null) throw new Error("accepted weak: " + p);
  if (passwordPolicyError("GoodPassw0rdX") !== null) throw new Error("rejected good");
});
