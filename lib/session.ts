import "server-only";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";

// The signed-in user, or null. The only place an acting user may come from.
export const getUser = async () => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
};

export const getUserId = async () => (await getUser())?.id ?? null;
