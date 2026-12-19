import { describe, expect, it } from "vitest";
import { AuthError, changePasswordSchema, emailLoginSchema, passwordSchema, resetPasswordSchema, studentLoginSchema } from "../index";

describe("passwordSchema", () => {
  it.each([["short1A", false], ["alllowercase123", false], ["ALLUPPERCASE123", false], ["NoDigitsHereAtAll", false],
           ["GoodPassw0rdX", true], ["a".repeat(70) + "A1bcd", false]])("%s -> %s", (p, ok) => {
    expect(passwordSchema.safeParse(p).success).toBe(ok);
  });
});
describe("student login schema", () => {
  it("accepts typical roll numbers", () => {
    for (const r of ["R-001", "2024/CS-12", "a12"]) expect(studentLoginSchema.safeParse({ rollNumber: r, password: "x" }).success).toBe(true);
  });
  it("rejects injection-like and empty input", () => {
    for (const r of ["", " ", "R 001", "R-001'; drop table--", "../etc", "x".repeat(40)])
      expect(studentLoginSchema.safeParse({ rollNumber: r, password: "x" }).success).toBe(false);
  });
});
describe("email login schema", () => {
  it("validates email format", () => {
    expect(emailLoginSchema.safeParse({ email: "t@school.edu", password: "x" }).success).toBe(true);
    expect(emailLoginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
  });
});
describe("change / reset password schemas", () => {
  it("requires matching confirmation and a different new password", () => {
    const base = { currentPassword: "OldPassw0rdX", newPassword: "NewPassw0rdX", confirmPassword: "NewPassw0rdX" };
    expect(changePasswordSchema.safeParse(base).success).toBe(true);
    expect(changePasswordSchema.safeParse({ ...base, confirmPassword: "Mismatch0rdXX" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...base, newPassword: base.currentPassword, confirmPassword: base.currentPassword }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ newPassword: "NewPassw0rdX", confirmPassword: "NewPassw0rdX" }).success).toBe(true);
  });
});
describe("AuthError", () => {
  it("has generic default messages that don't leak existence", () => {
    expect(new AuthError("invalid_credentials").message).not.toMatch(/not found|no such|exist/i);
  });
});
