export const APP_ROLES = ["admin", "teacher", "student"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export type AuthErrorCode =
  | "invalid_credentials" | "rate_limited" | "account_inactive" | "role_not_allowed"
  | "wrong_current_password" | "weak_password" | "network" | "unknown";

export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "Invalid credentials. Please check them and try again.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  account_inactive: "This account is inactive. Please contact the school office.",
  role_not_allowed: "This account cannot sign in to this app.",
  wrong_current_password: "Your current password is incorrect.",
  weak_password: "That password does not meet the password rules.",
  network: "Network problem. Check your connection and try again.",
  unknown: "Something went wrong. Please try again.",
};

export class AuthError extends Error {
  constructor(public code: AuthErrorCode, message?: string) {
    super(message ?? AUTH_ERROR_MESSAGES[code]);
    this.name = "AuthError";
  }
}

export interface AuthUser {
  id: string;
  role: AppRole;
  fullName: string;
  email: string | null;       // null for students (internal alias is never exposed)
  rollNumber: string | null;
  mustChangePassword: boolean;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
