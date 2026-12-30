import type { MetadataRoute } from 'next';

/**
 * Search engines may read the home page, published cards and the public
 * pages; the signed-in app, previews and one-time links are nobody's search
 * result.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/c/', '/legal/', '/developers', '/status'],
      disallow: [
        '/accept-invite', '/account', '/admin', '/analytics', '/app-login', '/billing', '/cards', '/dashboard',
        '/forgot-password', '/help', '/integrations', '/invitations', '/leads', '/link-chip', '/login', '/meet', '/notifications',
        '/preview', '/reset-password', '/sso', '/start', '/t/', '/tags', '/tap/', '/team', '/unsubscribe', '/verify-email', '/workspace',
      ],
    },
  };
}
