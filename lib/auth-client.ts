import { createAuthClient } from "better-auth/react";

// The browser side of Better Auth: authClient.signUp.email(), signIn.email(),
// signOut(), useSession(). It calls /api/auth on the same origin.
export const authClient = createAuthClient();
