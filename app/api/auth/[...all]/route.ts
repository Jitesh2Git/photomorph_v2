import { getAuth } from "@/lib/auth";

// Every Better Auth endpoint: /api/auth/sign-up/email, /api/auth/sign-in/email,
// /api/auth/get-session, /api/auth/sign-out, ...
const handler = async (request: Request) => {
  const auth = await getAuth();
  return auth.handler(request);
};

export const GET = handler;
export const POST = handler;
