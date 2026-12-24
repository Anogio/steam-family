import { type NextRequest, NextResponse } from 'next/server';
import { backendUrl } from '@/lib/backend-url';

/**
 * Serves the API from the frontend's own origin. The session cookie is then first-party, which
 * matters because browsers block cookies shared between two `*.up.railway.app` sites.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname.slice('/api'.length);
  return NextResponse.rewrite(new URL(path + request.nextUrl.search, backendUrl()));
}

export const config = { matcher: '/api/:path+' };
