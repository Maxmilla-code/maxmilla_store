import { createAuthClient } from "better-auth/react";

// No baseURL: the client talks to /api/auth on whatever origin served the page,
// so previews and other ports work. The server's own URL is BETTER_AUTH_URL.
export const authClient = createAuthClient();
