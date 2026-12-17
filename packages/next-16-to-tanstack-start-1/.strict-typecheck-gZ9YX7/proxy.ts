import { NextResponse, type NextRequest } from "./src/start/next/server";
export const config = { matcher: ["/admin/:path*"] };
export function proxy(request: NextRequest) {
  return NextResponse.redirect(new URL("/login", request.url));
}
