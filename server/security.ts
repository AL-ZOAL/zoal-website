import { Request, Response, NextFunction } from 'express';
import { isTrustedOrigin } from '../backend/csrf_origin';

// -------------------------------------------------------------
// 1. CONTENT SECURITY POLICY (CSP) & SECURITY HEADERS
// -------------------------------------------------------------
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
 const isProd = process.env.NODE_ENV === 'production';

 // Content Security Policy
 // Configured precisely to not break Vite/HMR in dev, and allow essential connections (Supabase, Google Fonts, Unsplash, and AI Studio Frame Wrapper)
 const cspDirectives = [
 "default-src 'self'",
 "worker-src 'self' blob:",
 "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.supabase.co https://*.supabase.in https://*.googleapis.com https://www.googletagmanager.com",
 "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
 "img-src 'self' data: blob: https://*.supabase.co https://*.supabase.in https://images.unsplash.com https://i.imgur.com https://*.google.com https://*.run.app https://api.mapbox.com https://*.tiles.mapbox.com https://*.mapbox.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org ",
 "connect-src 'self' ws: wss: https://*.supabase.co https://*.supabase.in https://api.studio https://*.google.com https://*.run.app https://www.googletagmanager.com https://api.mapbox.com https://events.mapbox.com https://*.tiles.mapbox.com https://*.mapbox.com https://nominatim.openstreetmap.org ",
 "font-src 'self' data: https://fonts.gstatic.com",
 "frame-src 'self' https://*.supabase.co",
 "frame-ancestors 'self' https://ai.studio https://*.google.com https://*.run.app"
 ];

 res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

 // HTTP Strict Transport Security (HSTS)
 if (isProd) {
 res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
 }

 // Prevent Clickjacking (using both modern frame-ancestors and legacy SAMEORIGIN for wide browser support)
 // Note: we let frame-ancestors allow AI Studio, while restricting general frame loading
 res.setHeader('X-Frame-Options', 'SAMEORIGIN');

 // Disable MIME sniffing
 res.setHeader('X-Content-Type-Options', 'nosniff');

 // Referrer Policy
 res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');

 // Prevent XSS in older legacy browsers
 res.setHeader('X-XSS-Protection', '1; mode=block');

 // Permissions Policy
 res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=(self)');

 next();
}

// -------------------------------------------------------------
// 2. RATE LIMITER (SLIDING WINDOW IN-MEMORY CACHE)
// -------------------------------------------------------------
interface RateLimitInfo {
 count: number;
 resetTime: number;
}

const ipCache = new Map<string, RateLimitInfo>();

export function rateLimiterMiddleware(maxRequests: number = 100, windowMs: number = 15 * 60 * 1000) {
 return (req: Request, res: Response, next: NextFunction) => {
 // Safely extract client IP taking proxies into account
 const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
 const ip = Array.isArray(rawIp) ? rawIp[0] : (typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown');
 
 const now = Date.now();

 let limitInfo = ipCache.get(ip);
 if (!limitInfo || now > limitInfo.resetTime) {
 limitInfo = {
 count: 0,
 resetTime: now + windowMs
 };
 }

 limitInfo.count++;
 ipCache.set(ip, limitInfo);

 // Set standard rate-limiting metadata headers
 res.setHeader('X-RateLimit-Limit', maxRequests);
 res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - limitInfo.count));
 res.setHeader('X-RateLimit-Reset', Math.ceil(limitInfo.resetTime / 1000));

 if (limitInfo.count > maxRequests) {
 return res.status(429).json({
 error: 'Too Many Requests',
 message: 'Too many requests originating from this source. Protection rate limit exceeded. Please retry in 15 minutes.'
 });
 }

 next();
 };
}

// -------------------------------------------------------------
// 3. CSRF INTEGRITY PROTECTION
// -------------------------------------------------------------
export function csrfProtectionMiddleware(req: Request, res: Response, next: NextFunction) {
 // Safe HTTP operations do not mutate state and are allowed immediately
 if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
 return next();
 }

 // Token-based authentication (Bearer authorization headers) is naturally secure against CSRF
 // since custom headers are not automatically attached by browsers (unlike cookies)
 const authHeader = req.headers.authorization;
 const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
 if (headerValue && headerValue.startsWith('Bearer ')) {
 return next();
 }

 // Fallback validation for other requests (e.g., matching origin and hosts)
 const origin = req.headers.origin;
 const host = req.headers.host;

 if (origin && host && !isTrustedOrigin(origin, host, requestProtocol(req))) {
 return res.status(403).json({
 error: 'Forbidden',
 message: 'CSRF Check Failed: Requester origin is untrusted.'
 });
 }

 next();
}

// -------------------------------------------------------------
// 4. XSS PREVENTION (RECURSIVE INPUT SANITIZATION)
// -------------------------------------------------------------
export function sanitizeValue(input: any, key?: string): any {
 if (typeof input === 'string') {
 // List of fields that should not have forward slashes encoded
 const skipSlashFields = new Set([
 'desktop_image', 'mobile_image', 'hero_image_desktop', 'hero_image_mobile',
 'image', 'image_url', 'thumbnail', 'thumbnail_url',
 'banner', 'banner_image', 'logo', 'logo_url',
 'icon', 'avatar', 'og_image', 'canonical_url', 'url', 'src', 'background_image',
 'images', 'image_urls', 'images360', 'gallery', 'image_urls_arr'
 ]);

 // Check if key is in skip list, OR if string value itself is a URL / image / asset path
 const isUrlValue =
 (key && skipSlashFields.has(key)) ||
 input.startsWith('http://') ||
 input.startsWith('https://') ||
 input.startsWith('blob:') ||
 input.startsWith('data:') ||
 input.startsWith('/') ||
 input.includes('supabase.co') ||
 input.includes('storage/v1/object') ||
 /&#x2F;/i.test(input);

 if (isUrlValue) {
 // Unescape any previously corrupted slashes
 let cleaned = input.replace(/&#x2F;/gi, '/');
 // If the URL string contains dangerous script tags or HTML characters, sanitize them without altering slashes
 if (/[<>"']/.test(cleaned)) {
 cleaned = cleaned
 .replace(/</g, '&lt;')
 .replace(/>/g, '&gt;')
 .replace(/"/g, '&quot;')
 .replace(/'/g, '&#x27;');
 }
 return cleaned;
 }

 // Transform characters used in HTML/JS injection attacks into safe HTML entities
 const sanitized = input
 .replace(/&/g, '&amp;')
 .replace(/</g, '&lt;')
 .replace(/>/g, '&gt;')
 .replace(/"/g, '&quot;')
 .replace(/'/g, '&#x27;')
 .replace(/\//g, '&#x2F;');

 return sanitized;
 }

 if (Array.isArray(input)) {
 return input.map(item => sanitizeValue(item, key));
 }

 if (typeof input === 'object' && input !== null) {
 const sanitizedObj: any = {};
 for (const k in input) {
 if (Object.prototype.hasOwnProperty.call(input, k)) {
 sanitizedObj[k] = sanitizeValue(input[k], k);
 }
 }
 return sanitizedObj;
 }

 return input;
}

export function xssSanitizerMiddleware(req: Request, res: Response, next: NextFunction) {
 if (req.body) req.body = sanitizeValue(req.body);
 if (req.query) req.query = sanitizeValue(req.query);
 if (req.params) req.params = sanitizeValue(req.params);
 next();
}

// -------------------------------------------------------------
// 5. SEO SITEMAP.XML & ROBOTS.TXT GENERATION ENDPOINTS
// -------------------------------------------------------------

// Public pages stay crawlable. Account, checkout and operational views are private.
const PRIVATE_ROUTES = [
 '/admin',
 '/dashboard',
 '/checkout',
 '/cart',
 '/track-order',
 '/wishlist',
 '/login',
 '/register',
 '/payment-simulate',
 '/map-selection',
 '/api/'
];

function requestProtocol(req: Request): string {
 const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
 if (forwarded === 'https' || forwarded === 'http') return forwarded;
 return req.secure ? 'https' : 'http';
}

export function serveRobotsTxt(req: Request, res: Response) {
 const host = req.headers.host || 'alzoal.com';
 const protocol = requestProtocol(req);
 const robots = [
 'User-agent: *',
 'Allow: /',
 ...PRIVATE_ROUTES.map((route) => `Disallow: ${route}`),
 '',
 `Sitemap: ${protocol}://${host}/sitemap.xml`
 ].join('\n');

 res.header('Content-Type', 'text/plain; charset=utf-8');
 res.header('Cache-Control', 'public, max-age=3600');
 res.send(`${robots}\n`);
}

export function serveSitemapXml(req: Request, res: Response) {
 const host = req.headers.host || 'alzoal.com';
 const protocol = req.secure ? 'https' : 'http';
 const domain = `${protocol}://${host}`;
 const now = new Date().toISOString().split('T')[0];

 const staticUrls = [
 { loc: '/', changefreq: 'daily', priority: '1.0' },
 { loc: '/store', changefreq: 'daily', priority: '0.9' },
 { loc: '/portfolio', changefreq: 'weekly', priority: '0.8' },
 { loc: '/about', changefreq: 'monthly', priority: '0.7' },
 { loc: '/branches', changefreq: 'monthly', priority: '0.7' },
 { loc: '/blog', changefreq: 'weekly', priority: '0.6' },
 { loc: '/contact', changefreq: 'monthly', priority: '0.5' },
 { loc: '/faq', changefreq: 'monthly', priority: '0.4' },
 { loc: '/shipping-policy', changefreq: 'yearly', priority: '0.3' },
 { loc: '/return-refund-policy', changefreq: 'yearly', priority: '0.3' },
 { loc: '/privacy-policy', changefreq: 'yearly', priority: '0.3' },
 { loc: '/terms-and-conditions', changefreq: 'yearly', priority: '0.3' },
 { loc: '/cookie-policy', changefreq: 'yearly', priority: '0.3' },
 { loc: '/data-deletion', changefreq: 'yearly', priority: '0.2' }
 ];

 let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
 xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n';

 staticUrls.forEach(url => {
 const en = `${domain}${url.loc}`;
 const ar = `${domain}${url.loc === '/' ? '/ar' : `/ar${url.loc}`}`;
 [en, ar].forEach((loc) => {
 xml += ' <url>\n';
 xml += ` <loc>${loc}</loc>\n`;
 xml += ` <xhtml:link rel="alternate" hreflang="en" href="${en}" />\n`;
 xml += ` <xhtml:link rel="alternate" hreflang="ar" href="${ar}" />\n`;
 xml += ` <xhtml:link rel="alternate" hreflang="x-default" href="${en}" />\n`;
 xml += ` <lastmod>${now}</lastmod>\n`;
 xml += ` <changefreq>${url.changefreq}</changefreq>\n`;
 xml += ` <priority>${url.priority}</priority>\n`;
 xml += ' </url>\n';
 });
 });

 xml += '</urlset>\n';

 res.header('Content-Type', 'application/xml; charset=utf-8');
 res.header('Cache-Control', 'public, max-age=3600');
 res.send(xml);
}
