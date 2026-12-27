import "server-only";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";

// The signed-in user's id, or null. The only place an acting user's id may come from.
export const getUserId = async () => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
};
