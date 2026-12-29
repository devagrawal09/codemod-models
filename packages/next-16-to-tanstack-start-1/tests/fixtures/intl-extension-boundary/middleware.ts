import {NextResponse} from 'next/server';

export function middleware() {
  const response = NextResponse.next();
  response.headers.set('x-orchard-middleware', 'ordinary');
  return response;
}
