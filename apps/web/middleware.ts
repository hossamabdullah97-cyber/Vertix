import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { CARD_SURFACE_HEADER } from './lib/surface';
import { VISITOR_COOKIE } from './lib/visitor-cookie';

const YEAR = 60 * 60 * 24 * 365;

export function middleware(request: NextRequest) {
  const token = request.cookies.get('vertex_token')?.value;
  const { pathname } = request.nextUrl;

  // A public card (/c/<slug>, nothing deeper, so any other path still gets the
  // app's not-found page with its translations): tell the root layout, which
  // keeps the app's i18n off it.
  if (/^\/c\/[^/]+\/?$/.test(pathname)) {
    const headers = new Headers(request.headers);
    headers.set(CARD_SURFACE_HEADER, '1');
    const res = NextResponse.next({ request: { headers } });
    // The visitor's anonymous id, set (and renewed) by the server: Safari keeps
    // what a page writes itself for a week, and would make someone back after
    // ten days a new person.
    const known = request.cookies.get(VISITOR_COOKIE)?.value;
    res.cookies.set(VISITOR_COOKIE, known && /^[\w-]{8,64}$/.test(known) ? known : crypto.randomUUID(), {
      maxAge: YEAR,
      path: '/',
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
    });
    return res;
  }

  // Define protected and public auth routes
  const isProtectedRoute =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/cards') ||
    pathname.startsWith('/leads') ||
    pathname.startsWith('/tags') ||
    pathname.startsWith('/team') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/billing') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/integrations') ||
    pathname.startsWith('/workspace');

  // A reset or invitation link must open even in a browser that is signed in.
  const isAuthRoute = pathname === '/login' || pathname === '/register';

  if (isProtectedRoute && !token) {
    const loginUrl = new URL('/login', request.url);
    // Back to this page once signed in.
    loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute && token) {
    // Already signed in: straight on to where they were going, if it is a
    // page of this app, otherwise home.
    const next = request.nextUrl.searchParams.get('next') ?? '';
    const safe = next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') && !/^\/(login|register)(\/|\?|$)/.test(next);
    return NextResponse.redirect(new URL(safe ? next : '/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/analytics/:path*',
    '/cards/:path*',
    '/leads/:path*',
    '/tags/:path*',
    '/team/:path*',
    '/admin/:path*',
    '/billing/:path*',
    '/notifications/:path*',
    '/integrations/:path*',
    '/workspace/:path*',
    '/login',
    '/register',
    '/c/:path*',
  ],
};
