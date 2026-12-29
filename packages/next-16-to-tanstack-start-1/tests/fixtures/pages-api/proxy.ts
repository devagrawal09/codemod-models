import { NextResponse, type NextRequest } from "next/server";

// Runs in front of every API route: a header and a cookie the response must keep.
export function proxy(_request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("x-proxy", "1");
  response.cookies.set("mw", "1");
  return response;
}

export const config = { matcher: "/api/:path*" };
