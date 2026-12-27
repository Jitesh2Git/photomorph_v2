import { type NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";

const AUTH_PAGES = ["/sign-in", "/sign-up"];

// Next 16's Proxy (formerly middleware) runs before the matched pages.
// Signed-in visitors skip the sign-in and sign-up pages; signed-out visitors
// go to sign-in instead of the profile, the library or the editor. Pages still check the session themselves.
export const proxy = async (request: NextRequest) => {
  const onAuthPage = AUTH_PAGES.includes(request.nextUrl.pathname);
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: request.headers });
    if (session && onAuthPage) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    if (!session && !onAuthPage) {
      return NextResponse.redirect(new URL("/sign-in", request.url));
    }
  } catch {
    // Database unreachable: show the page, which handles the error itself.
  }
  return NextResponse.next();
};

export const config = {
  matcher: ["/sign-in", "/sign-up", "/profile", "/library/:path*"],
};
