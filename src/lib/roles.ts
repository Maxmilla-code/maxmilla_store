// The only two roles. Kept apart from src/lib/auth.ts so scripts and type
// imports do not have to load Better Auth. The `user.role` column is plain
// text, so this list is the only thing that defines the valid values.
export const roles = ["customer", "admin"] as const;
export type Role = (typeof roles)[number];

export const isRole = (value: string): value is Role =>
  (roles as readonly string[]).includes(value);
