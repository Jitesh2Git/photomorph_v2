import { type NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";

// Next 16's Proxy (formerly middleware) runs before the matched pages.
// Signed-in visitors have no business on the sign-in and sign-up pages.
export const proxy = async (request: NextRequest) => {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: request.headers });
    if (session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  } catch {
    // Database unreachable: show the page; the form reports the error.
  }
  return NextResponse.next();
};

export const config = {
  matcher: ["/sign-in", "/sign-up"],
};
