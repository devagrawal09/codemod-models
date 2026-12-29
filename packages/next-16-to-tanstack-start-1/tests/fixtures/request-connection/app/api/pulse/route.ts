import {connection} from 'next/server';

export async function GET(request: Request) {
  await connection();
  const marker = new URL(request.url).searchParams.get('marker') ?? 'none';
  const shade = request.headers.get('x-garden-shade') ?? 'none';
  return Response.json({marker, shade});
}
