import { usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// The browser side of Better Auth: authClient.signUp.email(), signIn.email(),
// signOut(), updateUser(), changePassword(), deleteUser(). It calls /api/auth
// on the same origin. Client plugins mirror the server's (username).
export const authClient = createAuthClient({
  plugins: [usernameClient()],
});
