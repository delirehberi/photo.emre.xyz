/**
 * HTTP Security Headers & Cache Route Normalization
 * photo.emre.xyz
 */

/**
 * Standard Security Headers for photo.emre.xyz
 */
export const CSP_DIRECTIVES = [
  "default-src 'self' https:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https: wss:",
  "font-src 'self' data: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
] as const;

/**
 * Radix dialogs inject a dynamic `<style>` tag for scroll locking. Astro adds
 * hashes to `style-src`, which makes browsers ignore `'unsafe-inline'` for
 * style elements. `style-src-elem` restores inline style elements without
 * weakening `script-src`. Astro's config schema rejects this directive name,
 * and `insertDirective` repeats unknown names after every existing directive,
 * so it is appended to the last allowed config directive instead.
 */
export const STYLE_SRC_ELEM_DIRECTIVE =
  "style-src-elem 'self' 'unsafe-inline' https:";

/**
 * Directives passed to Astro's experimental CSP config. The schema only
 * accepts a fixed set of names, so `style-src-elem` rides on `frame-ancestors`.
 */
export const ASTRO_CSP_DIRECTIVES = [
  CSP_DIRECTIVES[0],
  CSP_DIRECTIVES[1],
  CSP_DIRECTIVES[2],
  CSP_DIRECTIVES[3],
  CSP_DIRECTIVES[4],
  CSP_DIRECTIVES[5],
  CSP_DIRECTIVES[6],
  `${CSP_DIRECTIVES[7]}; ${STYLE_SRC_ELEM_DIRECTIVE}`,
] as const;

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  // Astro supplies the HTML response policy, including its generated script hashes.
  'Content-Security-Policy':
    [
      ...CSP_DIRECTIVES,
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https:",
      STYLE_SRC_ELEM_DIRECTIVE,
    ].join('; ') + ';',
};

/**
 * Serializes JSON-LD for an inline `application/ld+json` data block.
 * Data blocks are never executed, so CSP script-src does not gate them and no
 * hash is needed. Escaping `<` keeps untrusted metadata (e.g. Nostr event
 * titles) from closing the element and injecting markup.
 */
export function serializeJsonLd(
  value: Record<string, unknown> | Array<Record<string, unknown>>,
): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

const TRAILING_SLASHES_PATTERN = /\/+$/;

/**
 * Reduces a pathname to its canonical form: trailing slashes are dropped and
 * the English locale prefix is removed, so `/en/events/` becomes `/events`.
 */
export function normalizePath(pathname: string): string {
  const withoutTrailingSlash =
    pathname.length > 1
      ? pathname.replace(TRAILING_SLASHES_PATTERN, '') || '/'
      : pathname;
  if (withoutTrailingSlash === '/en') {
    return '/';
  }
  if (withoutTrailingSlash.startsWith('/en/')) {
    return withoutTrailingSlash.slice(3);
  }
  return withoutTrailingSlash;
}

/**
 * Determines if a given path is eligible for edge caching.
 */
export function isCacheableRoute(pathname: string, method: string): boolean {
  if (method !== 'GET') {
    return false;
  }

  const path = normalizePath(pathname);

  // Never cache admin routes, login flows, creation forms, or cache manipulation endpoints
  if (
    path.startsWith('/admin') ||
    path.startsWith('/api/admin') ||
    path.startsWith('/api/cache') ||
    path === '/events/create' ||
    path.startsWith('/events/create')
  ) {
    return false;
  }

  // Cacheable public SSR routes and read-only JSON/XML endpoints
  return (
    path === '/' ||
    path === '/events' ||
    path === '/about' ||
    path === '/contact' ||
    path === '/policy' ||
    path === '/stats' ||
    path === '/api/stats' ||
    path === '/sitemap.xml' ||
    path.startsWith('/album') ||
    path.startsWith('/org')
  );
}
