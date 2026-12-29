import {NextResponse} from 'next/server';
import type {NextRequest} from 'next/server';
export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname === '/grove') {
    const response = NextResponse.redirect(new URL('/pond', request.url), 307);
    response.headers.set('x-garden-middleware', 'redirected');
    return response;
  }
  const response = NextResponse.next();
  response.headers.set('x-garden-middleware', 'passed');
  return response;
}
