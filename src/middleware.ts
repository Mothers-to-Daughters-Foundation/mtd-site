import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { isDisabledPath } from "@/lib/features";

export async function middleware(request: NextRequest) {
  // Messaging and scheduling are switched off (see src/lib/features.ts).
  if (isDisabledPath(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return await updateSession(request);
}

export const config = {
  // Run on all routes so the Supabase session cookie stays fresh while
  // browsing the public site too, excludes Next internals and static assets.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
