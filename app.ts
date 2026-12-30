import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import fsPromises from 'fs/promises';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { getSupabaseClient, getServiceSupabaseClient, getCleanSupabaseUrl, isSupabaseConfigured, SUPABASE_SQL_SCHEMA } from './backend/supabase.ts';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
const { Client } = pg;

import { BRANDING } from './src/constants.ts';
import { resolveBrandingLogo, resolveBrandingFavicon } from './src/lib/branding.ts';

const DEFAULT_BRANDING_LOGO = BRANDING.LOGO;
const DEFAULT_BRANDING_FAVICON = BRANDING.FAVICON;

import {
  storageUploadMiddleware,
  storageMultipleUploadMiddleware,
  uploadToSupabase,
  deleteFromSupabase,
  getOptimizedImageUrl
} from './backend/storage.ts';

import { PRODUCTS } from './src/data.ts';
import { friendlyToUUID } from './src/lib/uuidMapper.ts';
import { isProductStatusActive, isProductRowPublic, canViewNonPublicProducts } from './src/lib/productVisibility.ts';
import { legacyLanguageRedirect, localizedPath } from './src/lib/languageUrls.ts';
import { injectServerSEO, warmSeoData } from './backend/seo.ts';
import { getCachedJson, invalidateCachePrefix, invalidateCachedJson, queryRead } from './backend/db.ts';
import { pgSslOptions } from './backend/pg_tls.ts';

import { telemetry, telemetryMiddleware } from './backend/telemetry.ts';

import {
  getBlogPosts,
  getBlogPostById,
  getBlogPostPreview,
  createBlogPost,
  updateBlogPost,
  deleteBlogPost,
  getCategories,
  getTags,
  getComments,
  createComment,
  updateCommentStatus,
  deleteComment,
  getAuthors,
  generateBlogSitemap,
  generateBlogRss,
  subscribeNewsletter,
  searchBlog,
  trackBlogPostView,
  scheduleBlogPost,
  cancelPostSchedule,
  getSchedules,
  getSeo,
  upsertSeo,
  getRevisions,
  createRevision,
  getMedia,
  uploadMedia,
  updateMedia,
  deleteMedia,
  createCategory,
  updateCategory,
  deleteCategory
} from './server/blog.ts';

import * as cmsModule from './server/cms.ts';
import * as textsModule from './server/texts.ts';
import * as marketingModule from './server/marketing.ts';
import * as legalModule from './server/legal.ts';
import * as taxModule from './server/taxes.ts';
import * as aiModule from './server/ai.ts';
import {
  aiGatewayGenerate,
  aiGatewayBatch,
  getAIProviderStatus,
  rotateAIProviderKey,
  disableAIProvider
} from './server/ai_gateway.ts';
import * as aiTranslationsModule from './server/ai_translations.ts';
import shippingRoutes from './server/shipping_routes.ts';
import { DEFAULT_SHIPPING_RULES } from './server/shipping.ts';
import * as executiveModule from './server/executive.ts';
import * as analyticsModule from './server/analytics.ts';
import * as kpiModule from './server/kpi.ts';
import * as growthModule from './server/growth.ts';
import * as forecastingModule from './server/forecasting.ts';
import * as briefingModule from './server/briefing.ts';
import * as simulationModule from './server/simulation.ts';
import * as warehousesModule from './server/warehouses.ts';
import * as brandsModule from './server/brands.ts';
import * as productImportModule from './server/product_import.ts';
import * as healthMonitorModule from './server/health_monitor.ts';
import * as supportModule from './server/support.ts';
import * as crmModule from './server/crm.ts';
import * as staffModule from './server/staff.ts';
import * as adminModule from './server/admin.ts';
import * as operationsModule from './server/operations.ts';
import * as thirdPartyIntegrationsModule from './server/third_party_integrations.ts';
import categoriesHandler from './api/categories.ts';
import cmsSeoApp from './api/cms-seo.ts';
import inventoryHandler from './api/inventory.ts';
import customerInvoicesHandler from './api/customer-invoices.ts';
import customerOrdersHandler from './api/customer-orders.ts';
import dashboardAnalyticsHandler from './api/admin/dashboard-analytics.ts';
import processSchedulesHandler from './api/blog/cron/process-schedules.ts';
import paymentsHandler from './api/payments.ts';

import {
  securityHeadersMiddleware,
  rateLimiterMiddleware,
  csrfProtectionMiddleware,
  xssSanitizerMiddleware,
  authenticateRequest,
  optionalAuthenticate,
  syncSupabaseUser,
  requireRole,
  requirePermission,
  validateContactSecurity,
  serveRobotsTxt,
  serveSitemapXml
} from './backend/security.ts';

// Resolve ESM vs CJS paths safely
const __filename_esm = typeof import.meta !== 'undefined' && import.meta.url ? fileURLToPath(import.meta.url) : '';
const __dirname_esm = __filename_esm ? path.dirname(__filename_esm) : '';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Open the SEO database connection while the rest of the server boots, so the
// first product page does not wait for a cold TLS handshake.
void warmSeoData();

// A failing async handler must not stop the whole server.
// Example: a section that needs a missing secret must return an error, not kill every other section.
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (error) => {
  console.error('[uncaughtException]', error);
});

// Shared Gemini client utility (Server-side ONLY, User-Agent set for telemetry)
let _aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return _aiClient;
}

// Apply high-performance dynamic compression on all payloads
app.use(compression());

// Parse json payloads
app.use(express.json({
  limit: '50mb',
  verify: (req: any, _res, buf) => {
    if (req.originalUrl?.split('?')[0] === '/api/webhooks/whatsapp') {
      req.rawBody = Buffer.from(buf);
    }
  }
}));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Apply dynamic sovereign security headers (CSP, HSTS, Clickjacking, MIME checks, Permissions, Referrer)
app.use(securityHeadersMiddleware);

// HTTP caching policy. Public catalog/CMS reads may be cached briefly by the browser
// or CDN. Every other API response stays private and must not be cached (orders,
// cart, checkout, auth and admin data).
const PUBLIC_GET_API_PATHS = new Set(['/api/products', '/api/homepage-heroes', '/api/branding', '/api/categories']);
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.startsWith('/api')) {
    if (PUBLIC_GET_API_PATHS.has(req.path) && !req.headers.authorization) {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=120');
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
  }
  next();
});

// Drop the public catalog cache after a successful product write so the storefront
// never shows an old price, stock level or product list.
const invalidateCatalogOnSuccess = (req: any, res: any, next: any) => {
  res.on('finish', () => {
    if (res.statusCode < 400) {
      invalidateCachedJson('public:catalog');
      invalidateCachePrefix('public:products:');
    }
  });
  next();
};

// Clean incoming payload data recursively against Cross-Site Scripting (XSS) injections
app.use(xssSanitizerMiddleware);

// Validate requests to prevent Cross-Site Request Forgery (CSRF)
app.use(csrfProtectionMiddleware);

// Send old language-query URLs to their clean language path with a permanent redirect.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/api') || /\.[a-zA-Z0-9]+$/.test(req.path)) return next();
  const rawUrl = req.originalUrl || req.url || '';
  const queryIndex = rawUrl.indexOf('?');
  const search = queryIndex >= 0 ? rawUrl.slice(queryIndex + 1) : '';
  const legacyTarget = legacyLanguageRedirect(req.path, search);
  if (legacyTarget) return res.redirect(301, legacyTarget);
  if (req.path === '/ar/') {
    return res.redirect(301, `/ar${search ? `?${search}` : ''}`);
  }
  // The old /home alias is the same page as the localized home page.
  if (req.path === '/home') return res.redirect(301, '/');
  if (req.path === '/ar/home') return res.redirect(301, '/ar');
  // Entity URLs that the storefront never had as pages go to their single store URL.
  const entityMatch = /^(\/ar)?\/(product|category|collection)\/(.+?)\/?$/.exec(req.path);
  if (entityMatch) {
    const [, arPrefix, kind, rawId] = entityMatch;
    let id = rawId;
    try { id = decodeURIComponent(rawId); } catch {}
    const target = localizedPath(`/store?${kind}=${encodeURIComponent(id)}`, arPrefix ? 'ar' : 'en');
    return res.redirect(301, target);
  }
  return next();
});

// Meta webhook traffic uses a dedicated IP limiter and HMAC authentication.
app.use('/api/webhooks/whatsapp', rateLimiterMiddleware(60, 15 * 60 * 1000));

app.get('/api/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || '';

  if (!expectedToken) {
    return res.status(503).json({ error: 'WhatsApp webhook verification is not configured.' });
  }
  if (typeof mode !== 'string' || typeof token !== 'string' || typeof challenge !== 'string'
      || token.length > 1024 || challenge.length === 0 || challenge.length > 2048) {
    return res.status(400).json({ error: 'Invalid WhatsApp verification parameters.' });
  }

  const supplied = Buffer.from(token, 'utf8');
  const expected = Buffer.from(expectedToken, 'utf8');
  const tokenMatches = supplied.length === expected.length && timingSafeEqual(supplied, expected);
  if (mode !== 'subscribe' || !tokenMatches) {
    return res.status(403).json({ error: 'WhatsApp webhook verification failed.' });
  }
  return res.status(200).type('text/plain').send(challenge);
});

app.post('/api/webhooks/whatsapp', (req, res) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET || '';
  const signature = req.get('x-hub-signature-256') || '';
  const rawBody = (req as any).rawBody as Buffer | undefined;

  if (!appSecret) {
    return res.status(503).json({ error: 'WhatsApp webhook signature validation is not configured.' });
  }
  if (!Buffer.isBuffer(rawBody) || !/^sha256=[0-9a-f]{64}$/i.test(signature)) {
    return res.status(401).json({ error: 'Invalid WhatsApp webhook signature.' });
  }

  const supplied = Buffer.from(signature.slice(7), 'hex');
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return res.status(401).json({ error: 'Invalid WhatsApp webhook signature.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Invalid WhatsApp webhook payload.' });
  }
  // Acknowledge authenticated delivery. Business-event processing is intentionally
  // separate and must be implemented with idempotency before enabling side effects.
  return res.status(200).json({ received: true });
});

// Establish rate-limiting on API endpoints to prevent brute-forcing and DoS
app.use('/api', rateLimiterMiddleware(300, 15 * 60 * 1000)); // 300 anonymous requests, or 3000 per signed-in session, per 15 mins

// Attach enterprise request tracing and telemetry middleware
app.use(telemetryMiddleware);

// Expose telemetry metrics API
app.get('/api/admin/third-party-integrations', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.listThirdPartyIntegrations);
app.post('/api/admin/third-party-integrations', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.createThirdPartyIntegration);
app.patch('/api/admin/third-party-integrations/:id', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.updateThirdPartyIntegration);
app.delete('/api/admin/third-party-integrations/:id', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.deleteThirdPartyIntegration);
app.post('/api/admin/third-party-integrations/:id/test', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.testThirdPartyIntegration);
app.get('/api/admin/third-party', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.listThirdPartyIntegrations);
app.post('/api/admin/third-party', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.createThirdPartyIntegration);
app.patch('/api/admin/third-party/:id', authenticateRequest, requireRole(['owner', 'admin']), (req, res) => {
  if (req.body?.status === 'active') return thirdPartyIntegrationsModule.testThirdPartyIntegration(req, res);
  return thirdPartyIntegrationsModule.updateThirdPartyIntegration(req, res);
});
app.delete('/api/admin/third-party/:id', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.deleteThirdPartyIntegration);
app.post('/api/admin/third-party/:id/test', authenticateRequest, requireRole(['owner', 'admin']), thirdPartyIntegrationsModule.testThirdPartyIntegration);

app.get('/api/telemetry/metrics', authenticateRequest, requireRole(['owner', 'admin']), (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    metrics: telemetry.getMetrics(),
    recentEvents: telemetry.getRecentEvents(20)
  });
});

// Serve automated, dynamic search crawler optimization indices
app.get('/robots.txt', serveRobotsTxt);
app.get('/sitemap.xml', serveSitemapXml);

// Initialize local database paths
const DATA_DIR = path.join(process.cwd(), 'data');
const EMAIL_DB_PATH = path.join(DATA_DIR, 'email_history.json');

const isVercel = process.env.VERCEL === '1' || process.env.VERCEL === 'true' || process.env.NODE_ENV === 'production';

async function initializeEmailDb() {
  if (isVercel) {
    return; // Bypass local directory initialization in serverless production env
  }
  try {
    await fsPromises.mkdir(DATA_DIR, { recursive: true });
    try {
      await fsPromises.access(EMAIL_DB_PATH);
    } catch {
      await fsPromises.writeFile(EMAIL_DB_PATH, JSON.stringify([], null, 2));
    }
  } catch (err) {
    console.error('Error initializing email database directory:', err);
  }
}

// Interface for database record
interface EmailLog {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  orderDate: string;
  totalAmount: number;
  deliveryStatus: 'sent' | 'failed' | 'retrying' | 'smtp_not_configured';
  attemptsCount: number;
  sentAt?: string;
  lastAttemptAt: string;
  logs: string[];
  orderData: any;
}

// -------------------------------------------------------------
// CORE EMAIL LOG ACCESSORS (Asynchronous File Operations)
// -------------------------------------------------------------

async function readEmailDb(): Promise<EmailLog[]> {
  if (isVercel) {
    return []; // No local file read in serverless production env
  }
  try {
    const data = await fsPromises.readFile(EMAIL_DB_PATH, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading email database:', error);
    return [];
  }
}

async function writeEmailDb(logs: EmailLog[]) {
  if (isVercel) {
    return; // No local file write in serverless production env
  }
  try {
    await fsPromises.writeFile(EMAIL_DB_PATH, JSON.stringify(logs, null, 2));
  } catch (error) {
    console.error('Error writing to email database:', error);
  }
}

// -------------------------------------------------------------
// SUPABASE EMAIL LOG CONVERTERS & ASYNC ACCESSORS
// -------------------------------------------------------------

function toSupabaseEmailLog(el: EmailLog) {
  return {
    id: el.id,
    order_id: el.orderId,
    customer_name: el.customerName,
    customer_email: el.customerEmail,
    order_date: el.orderDate,
    total_amount: el.totalAmount,
    delivery_status: el.deliveryStatus,
    attempts_count: el.attemptsCount,
    sent_at: el.sentAt || null,
    last_attempt_at: el.lastAttemptAt,
    logs: el.logs || [],
    order_data: el.orderData || {}
  };
}

function fromSupabaseEmailLog(sel: any): EmailLog {
  return {
    id: sel.id,
    orderId: sel.order_id,
    customerName: sel.customer_name,
    customerEmail: sel.customer_email,
    orderDate: sel.order_date,
    totalAmount: Number(sel.total_amount),
    deliveryStatus: sel.delivery_status,
    attemptsCount: sel.attempts_count,
    sentAt: sel.sent_at,
    lastAttemptAt: sel.last_attempt_at,
    logs: sel.logs || [],
    orderData: sel.order_data || {}
  };
}

async function readEmailDbAsync(): Promise<EmailLog[]> {
  const supabase = getServiceSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase.from('zoal_email_logs').select('*');
      if (error) {
        console.warn('⚠️ Supabase readEmailDb failed, falling back to local JSON:', error.message);
        return await readEmailDb();
      }
      return (data || []).map(fromSupabaseEmailLog);
    } catch (err: any) {
      console.warn('⚠️ Supabase readEmailDb exception, falling back to local JSON:', err.message || err);
      return await readEmailDb();
    }
  }
  return await readEmailDb();
}

async function writeEmailDbAsync(logs: EmailLog[]) {
  // Always update local backup
  await writeEmailDb(logs);

  const supabase = getServiceSupabaseClient();
  if (supabase) {
    try {
      const dbLogs = logs.map(toSupabaseEmailLog);
      const { error } = await supabase.from('zoal_email_logs').upsert(dbLogs);
      if (error) {
        console.error('❌ Supabase writeEmailDb error:', error.message);
      }
    } catch (err: any) {
      console.error('❌ Supabase writeEmailDb exception:', err.message || err);
    }
  }
}

// Helper to generate custom transaction lifecycle HTML email templates (Phase 13)
function generatePaymentLifecycleEmailHtml(order: any, type: 'payment_success' | 'payment_failed' | 'refund' | 'invoice'): string {
  const isAr = order.emailLanguage === 'ar';
  const formattedDate = order.date || new Date().toISOString().substring(0, 10);
  
  let title = "Sovereign update";
  let subtitle = "Status notification";
  let statusColor = "#D4AF37"; // gold
  let message = "";
  let iconHtml = "✓";

  if (type === 'payment_success') {
    title = isAr ? "تم استلام الدفع بنجاح" : "Payment Captured Successfully";
    subtitle = isAr ? "شكراً لتسوقكم مع زُوال" : "Thank you for choosing ZOAL Group";
    message = isAr 
      ? `تمت معالجة معاملتك المالية بنجاح للطلب رقم <strong>${order.id}</strong> بمبلغ <strong>${order.total.toFixed(2)} SAR</strong>.`
      : `Your payment transaction for order <strong>${order.id}</strong> of <strong>${order.total.toFixed(2)} SAR</strong> was captured successfully.`;
    iconHtml = "✓";
    statusColor = "#10b981"; // green
  } else if (type === 'payment_failed') {
    title = isAr ? "فشل عملية الدفع" : "Payment Authorization Failed";
    subtitle = isAr ? "يرجى مراجعة تفاصيل البطاقة" : "Please check your payment details";
    message = isAr 
      ? `لم نتمكن من تفويض عملية الدفع للطلب رقم <strong>${order.id}</strong>. يمكنك محاولة الدفع مرة أخرى من لوحة التحكم الخاصة بك.`
      : `We were unable to authorize the payment for order <strong>${order.id}</strong>. You can retry the payment anytime from your Customer Dashboard.`;
    iconHtml = "✕";
    statusColor = "#ef4444"; // red
  } else if (type === 'refund') {
    title = isAr ? "تم استرجاع المبلغ بنجاح" : "Refund Processed Successfully";
    subtitle = isAr ? "تأكيد عملية الاسترجاع" : "Refund Confirmation Notice";
    const refundAmt = order.refundAmount || order.total;
    message = isAr 
      ? `تمت معالجة استرجاع مبلغ وقدره <strong>${refundAmt.toFixed(2)} SAR</strong> للطلب رقم <strong>${order.id}</strong> بنجاح.`
      : `A sovereign refund of <strong>${refundAmt.toFixed(2)} SAR</strong> has been processed successfully for order <strong>${order.id}</strong>.`;
    iconHtml = "↺";
    statusColor = "#f59e0b"; // amber
  } else if (type === 'invoice') {
    title = isAr ? "الفاتورة الضريبية الرسمية" : "Official Tax Invoice Ready";
    subtitle = isAr ? "مجموعة زُوال التجارية" : "ZOAL Group Commercial Invoice";
    message = isAr 
      ? `تم إصدار الفاتورة الضريبية الرسمية للطلب رقم <strong>${order.id}</strong> بمبلغ إجمالي <strong>${order.total.toFixed(2)} SAR</strong> (شاملاً ضريبة القيمة المضافة 15%).`
      : `Your tax invoice of <strong>${order.total.toFixed(2)} SAR</strong> has been generated for order <strong>${order.id}</strong> (inclusive of 15% VAT).`;
    iconHtml = "🧾";
    statusColor = "#d4af37"; // gold
  }

  return `
<!DOCTYPE html>
<html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      background-color: #000000;
      color: #ffffff;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      -webkit-text-size-adjust: none;
      -ms-text-size-adjust: none;
    }
    @media only screen and (max-width: 600px) {
      .container {
        width: 100% !important;
        padding: 15px !important;
      }
    }
  </style>
</head>
<body style="background-color: #000000; color: #ffffff; padding: 20px 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #000000; width: 100%;">
    <tr>
      <td align="center">
        <!-- Main Wrapper (600px max) -->
        <table class="container" width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #050505; border: 1px solid #1c180e; border-radius: 4px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.9);">
          
          <!-- Double Gold Border Header Spacer -->
          <tr>
            <td height="4" style="background: linear-gradient(90deg, #8F6F27 0%, #E2C573 50%, #8F6F27 100%);"></td>
          </tr>

          <!-- Corporate Brand Banner -->
          <tr>
            <td align="center" style="padding: 40px 40px 25px 40px; border-bottom: 1px solid #111111;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="text-align: center;">
                <tr>
                  <td>
                    <!-- Elegant Serif Logo Text -->
                    <div style="font-family: 'Times New Roman', Times, 'Playfair Display', Georgia, serif; font-size: 32px; font-weight: bold; color: #D4AF37; letter-spacing: 0.35em; text-transform: uppercase; margin-bottom: 5px;">
                      ZOAL
                    </div>
                    <div style="font-size: 9px; font-weight: 500; color: #8F6F27; letter-spacing: 0.55em; text-transform: uppercase;">
                      Curated Excellence
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Notification Announcement Message -->
          <tr>
            <td style="padding: 40px 40px 20px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding-bottom: 20px;">
                    <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; border-radius: 50%; background-color: rgba(212, 175, 55, 0.1); border: 1px solid ${statusColor}; text-align: center; color: ${statusColor}; font-size: 20px; font-weight: bold;">
                      ${iconHtml}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <h1 style="margin: 0 0 10px 0; font-family: 'Times New Roman', Times, Georgia, serif; font-size: 22px; font-weight: normal; color: #ffffff; letter-spacing: 0.1em; text-transform: uppercase;">
                      ${title}
                    </h1>
                    <p style="margin: 0 0 5px 0; font-size: 11px; font-family: monospace; color: #8f6f27; text-transform: uppercase; letter-spacing: 0.15em;">
                      ${subtitle}
                    </p>
                    <p style="margin: 15px 0 0 0; font-size: 13px; color: #a1a1aa; line-height: 1.6; max-width: 440px; text-align: center;">
                      ${message}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Metadata block -->
          <tr>
            <td style="padding: 0 40px 40px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0a0a0a; border: 1px solid #16130b; border-radius: 2px; padding: 20px;">
                <tr>
                  <td valign="top" style="font-size: 11px; font-family: monospace; line-height: 1.8; color: #a1a1aa;">
                    <strong style="color: #D4AF37; font-size: 12px; display: block; margin-bottom: 8px;">AUDITED Lifcycle details / تفاصيل المعاملة:</strong>
                    Order Serial: ${order.id}<br>
                    Creation Timestamp: ${formattedDate}<br>
                    Secure Gate Reference: ${order.paymentId || 'Sovereign_Mock_Gateway'}<br>
                    Transaction ID: ${order.transactionId || 'Moyasar_Sim_Txn'}<br>
                    Authorized Gateway: Moyasar (Kingdom of Saudi Arabia)<br>
                    Total Secured: ${order.total.toFixed(2)} SAR
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Double Gold Border Footer Divider -->
          <tr>
            <td height="1" style="background-color: #1a1a1a;"></td>
          </tr>

          <!-- Corporate Brand Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #030303; text-align: center; font-size: 11px; color: #52525b; line-height: 1.6;">
              <p style="margin: 0 0 5px 0; font-family: 'Times New Roman', Times, Georgia, serif; font-size: 14px; color: #8F6F27; letter-spacing: 0.2em; text-transform: uppercase;">
                ZOAL Group
              </p>
              <p style="margin: 0 0 15px 0; font-size: 9px; letter-spacing: 0.1em; color: #3f3f46;">
                KINGDOM OF SAUDI ARABIA | المملكة العربية السعودية
              </p>
              <p style="margin: 0;">
                If you have any questions, please contact our guest relation desk at <a href="mailto:support@zoalgroup.com" style="color: #D4AF37; text-decoration: none;">support@zoalgroup.com</a>.<br>
                هذا البريد مرسل تلقائياً، يرجى عدم الرد عليه.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// Helper to generate the luxury HTML email template
function generateOrderEmailHtml(order: any): string {
  const isAr = order.emailLanguage === 'ar';
  
  // Format dates and delivery estimates
  const formattedDate = order.date || new Date().toISOString().substring(0, 10);
  const estimatedDelivery = order.deliveryMethod === 'Local Delivery' 
    ? 'Same-day or Next-day (Within Al Hofuf)' 
    : '2 to 4 Business Days (Priority Courier)';

  // Build rows for products
  const productsHtml = (order.items || []).map((item: any) => `
    <tr style="border-bottom: 1px solid #1a1a1a;">
      <td style="padding: 12px 0; font-size: 13px; color: #ffffff;">
        <div style="font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">${item.name}</div>
        ${item.selectedOption ? `<div style="font-size: 10px; color: #D4AF37; margin-top: 4px; font-family: monospace;">[${item.selectedOption}]</div>` : ''}
      </td>
      <td style="padding: 12px 0; text-align: center; font-size: 13px; color: #a1a1aa; font-family: monospace;">
        ${item.quantity}
      </td>
      <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #ffffff; font-family: monospace; font-weight: bold;">
        ${item.price.toFixed(2)} SAR
      </td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html>
<html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your ZOAL Order Confirmed</title>
  <style>
    body {
      background-color: #000000;
      color: #ffffff;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      -webkit-text-size-adjust: none;
      -ms-text-size-adjust: none;
    }
    @media only screen and (max-width: 600px) {
      .container {
        width: 100% !important;
        padding: 15px !important;
      }
      .footer-cols {
        display: block !important;
      }
      .footer-col {
        width: 100% !important;
        margin-bottom: 20px !important;
        text-align: center !important;
      }
    }
  </style>
</head>
<body style="background-color: #000000; color: #ffffff; padding: 20px 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #000000; width: 100%;">
    <tr>
      <td align="center">
        <!-- Main Wrapper (600px max) -->
        <table class="container" width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #050505; border: 1px solid #1c180e; border-radius: 4px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.9);">
          
          <!-- Double Gold Border Header Spacer -->
          <tr>
            <td height="4" style="background: linear-gradient(90deg, #8F6F27 0%, #E2C573 50%, #8F6F27 100%);"></td>
          </tr>

          <!-- Corporate Brand Banner -->
          <tr>
            <td align="center" style="padding: 40px 40px 25px 40px; border-bottom: 1px solid #111111;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="text-align: center;">
                <tr>
                  <td>
                    <!-- Elegant Serif Logo Text -->
                    <div style="font-family: 'Times New Roman', Times, 'Playfair Display', Georgia, serif; font-size: 32px; font-weight: bold; color: #D4AF37; letter-spacing: 0.35em; text-transform: uppercase; margin-bottom: 5px;">
                      ZOAL
                    </div>
                    <div style="font-size: 9px; font-weight: 500; color: #8F6F27; letter-spacing: 0.55em; text-transform: uppercase;">
                      Curated Excellence
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Confirmation Announcement Message -->
          <tr>
            <td style="padding: 40px 40px 20px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding-bottom: 20px;">
                    <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; border-radius: 50%; background-color: rgba(212, 175, 55, 0.1); border: 1px solid rgba(212, 175, 55, 0.3); text-align: center; color: #D4AF37; font-size: 20px; font-weight: bold;">
                      ✓
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <h1 style="margin: 0 0 10px 0; font-family: 'Times New Roman', Times, Georgia, serif; font-size: 22px; font-weight: normal; color: #ffffff; letter-spacing: 0.1em; text-transform: uppercase;">
                      Order Placed Successfully
                    </h1>
                    <p style="margin: 0; font-size: 13px; color: #a1a1aa; line-height: 1.6; max-width: 420px; text-align: center;">
                      Thank you for your order, <strong>${order.customerName}</strong>. Your order has been received successfully and is now being processed.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Customer & Order Identifiers -->
          <tr>
            <td style="padding: 0 40px 20px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0a0a0a; border: 1px solid #16130b; border-radius: 2px; padding: 20px;">
                <tr>
                  <td width="50%" valign="top" style="font-size: 12px; line-height: 1.8;">
                    <span style="color: #666666; text-transform: uppercase; letter-spacing: 0.05em; font-size: 9px; font-weight: bold; display: block; margin-bottom: 4px;">Order Details</span>
                    <strong style="color: #ffffff; font-size: 13px; color: #D4AF37; font-family: monospace;">${order.id}</strong><br>
                    <span style="color: #a1a1aa;">Date: ${formattedDate}</span><br>
                    <span style="color: #a1a1aa;">Payment: ${order.paymentMethod}</span>
                  </td>
                  <td width="50%" valign="top" style="font-size: 12px; line-height: 1.8;">
                    <span style="color: #666666; text-transform: uppercase; letter-spacing: 0.05em; font-size: 9px; font-weight: bold; display: block; margin-bottom: 4px;">Shipping Address</span>
                    <span style="color: #ffffff; font-weight: 500;">${order.customerName}</span><br>
                    <span style="color: #a1a1aa; display: block; line-height: 1.4; margin-top: 2px;">${order.address}</span><br>
                    <span style="color: #a1a1aa;">Phone: ${order.phone}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Ordered Products Table Section -->
          <tr>
            <td style="padding: 10px 40px 20px 40px;">
              <div style="font-size: 10px; color: #8F6F27; font-weight: bold; text-transform: uppercase; letter-spacing: 0.2em; border-bottom: 1px solid #222222; padding-bottom: 8px; margin-bottom: 5px;">
                Ordered Items Review
              </div>
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <thead>
                  <tr style="border-bottom: 1px solid #222222;">
                    <th align="left" style="padding: 10px 0; font-size: 10px; color: #666666; text-transform: uppercase; letter-spacing: 0.1em; font-weight: bold;">Product</th>
                    <th align="center" style="padding: 10px 0; font-size: 10px; color: #666666; text-transform: uppercase; letter-spacing: 0.1em; font-weight: bold; width: 60px;">Qty</th>
                    <th align="right" style="padding: 10px 0; font-size: 10px; color: #666666; text-transform: uppercase; letter-spacing: 0.1em; font-weight: bold; width: 100px;">Price</th>
                  </tr>
                </thead>
                <tbody>
                  ${productsHtml}
                </tbody>
              </table>
            </td>
          </tr>

          <!-- Summary Pricing Rows -->
          <tr>
            <td style="padding: 0 40px 30px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-top: 1px solid #1a1a1a; padding-top: 15px;">
                <tr>
                  <td width="60%"></td>
                  <td width="40%">
                    <table width="100%" border="0" cellspacing="0" cellpadding="5" style="font-size: 12px; line-height: 1.5; color: #a1a1aa;">
                      <tr>
                        <td align="left">Subtotal:</td>
                        <td align="right" style="font-family: monospace; color: #ffffff;">${order.subtotal.toFixed(2)} SAR</td>
                      </tr>
                      <tr>
                        <td align="left">Shipping:</td>
                        <td align="right" style="font-family: monospace; color: #D4AF37;">${order.shipping === 0 ? 'FREE' : `${order.shipping.toFixed(2)} SAR`}</td>
                      </tr>
                      <tr style="font-size: 14px; font-weight: bold; color: #ffffff;">
                        <td align="left" style="padding-top: 10px; border-top: 1px solid #222222;">Total:</td>
                        <td align="right" style="padding-top: 10px; border-top: 1px solid #222222; font-family: monospace; color: #D4AF37;">${order.total.toFixed(2)} SAR</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Shipping Courier Expectations -->
          <tr>
            <td style="padding: 0 40px 30px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #080808; border-left: 2px solid #D4AF37; padding: 15px; border-radius: 1px;">
                <tr>
                  <td style="font-size: 12px; line-height: 1.6; color: #a1a1aa;">
                    <strong style="color: #ffffff; text-transform: uppercase; font-size: 10px; letter-spacing: 0.05em; display: block; margin-bottom: 4px;">Delivery Estimation</strong>
                    Method: <strong>${order.deliveryMethod || 'Regional Delivery'}</strong><br>
                    Estimated delivery time: <strong>${estimatedDelivery}</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Support & WhatsApp Communication footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #020202; border-top: 1px solid #111111;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" class="footer-cols">
                <tr>
                  <!-- WhatsApp Support Card -->
                  <td class="footer-col" width="50%" valign="top" style="padding-right: 15px;">
                    <div style="font-size: 11px; font-weight: bold; color: #D4AF37; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 8px;">
                      Customer Support
                    </div>
                    <p style="margin: 0 0 10px 0; font-size: 11px; color: #71717a; line-height: 1.5;">
                      For adjustments, immediate tracking assistance, or custom bespoke order requirements.
                    </p>
                    <a href="https://wa.me/966567699315" target="_blank" style="display: inline-block; padding: 8px 14px; background-color: #124233; color: #ffffff; font-size: 10.5px; font-weight: bold; text-decoration: none; border-radius: 2px; text-transform: uppercase; letter-spacing: 0.05em;">
                      💬 WhatsApp Support
                    </a>
                  </td>

                  <!-- Company details -->
                  <td class="footer-col" width="50%" valign="top" style="padding-left: 15px;">
                    <div style="font-size: 11px; font-weight: bold; color: #ffffff; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 8px;">
                      ZOAL GROUP
                    </div>
                    <div style="font-size: 11px; color: #71717a; line-height: 1.6;">
                      📍 Al Hofuf, Saudi Arabia<br>
                      📞 +966 56 769 9315<br>
                      ✉ <a href="mailto:alzoal3003@gmail.com" style="color: #71717a; text-decoration: underline;">alzoal3003@gmail.com</a><br>
                      🕒 Support Hours: 08:00 AM – 12:00 AM
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Closing disclaimer statement -->
          <tr>
            <td align="center" style="padding: 25px 40px; background-color: #000000; font-size: 9px; color: #444444; letter-spacing: 0.05em; line-height: 1.5; border-top: 1px solid #080808;">
              This is an automated order transaction message. Please do not reply directly to this mail address.<br>
              © 2026 ZOAL Group. Curated Luxury Coffee, Fashion & Homeware. All Rights Reserved.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// Background retry mechanism (Phase 13)
async function sendEmailWithRetry(
  order: any, 
  emailLogId: string, 
  maxAttempts = 3, 
  delayMs = 2000, 
  emailType: 'confirmation' | 'payment_success' | 'payment_failed' | 'refund' | 'invoice' = 'confirmation'
) {
  let attempt = 1;
  let success = false;
  let lastError = '';

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT || '465');
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpFrom = process.env.SMTP_FROM || 'orders@zoalgroup.com';

  const logs = await readEmailDbAsync();
  const recordIndex = logs.findIndex((r) => r.id === emailLogId);

  if (recordIndex === -1) {
    console.error(`Email log record ${emailLogId} not found in database.`);
    return;
  }

  const record = logs[recordIndex];

  if (!smtpHost || !smtpUser || !smtpPass) {
    const warning = 'SMTP details are not configured in environment variables. Email could not be sent, logged as unconfigured SMTP.';
    console.warn(warning);
    record.deliveryStatus = 'smtp_not_configured';
    record.logs.push(`[${new Date().toISOString()}] ${warning}`);
    await writeEmailDbAsync(logs);
    return;
  }

  // Configure Transporter dynamically (lazy-loaded so it never crashes if config is invalid or missing)
  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465, // true for port 465, false for other ports
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  // Select dynamic HTML and subject based on the emailType
  const emailHtml = emailType === 'confirmation' 
    ? generateOrderEmailHtml(order) 
    : generatePaymentLifecycleEmailHtml(order, emailType);

  let subject = `✅ Your ZOAL Order Has Been Confirmed`;
  if (emailType === 'payment_success') {
    subject = `💳 ZOAL Payment Captured Successfully / تم استلام الدفع بنجاح`;
  } else if (emailType === 'payment_failed') {
    subject = `❌ ZOAL Payment Authorization Failed / فشل عملية الدفع`;
  } else if (emailType === 'refund') {
    subject = `🔄 ZOAL Sovereign Refund Processed / تأكيد استرجاع المبلغ`;
  } else if (emailType === 'invoice') {
    subject = `🧾 ZOAL Official Tax Invoice Ready / الفاتورة الضريبية الرسمية`;
  }

  while (attempt <= maxAttempts && !success) {
    try {
      record.lastAttemptAt = new Date().toISOString();
      record.attemptsCount = attempt;
      record.logs.push(`[${new Date().toISOString()}] Attempt ${attempt} of ${maxAttempts} started.`);
      
      await transporter.sendMail({
        from: `"ZOAL Group" <${smtpFrom}>`,
        to: order.email,
        subject: subject,
        html: emailHtml,
      });

      success = true;
      record.deliveryStatus = 'sent';
      record.sentAt = new Date().toISOString();
      record.logs.push(`[${new Date().toISOString()}] Email sent successfully on attempt ${attempt}.`);
      console.log(`Order lifecycle email (${emailType}) for order ${order.id} sent successfully to ${order.email}.`);
    } catch (error: any) {
      lastError = error.message || String(error);
      record.logs.push(`[${new Date().toISOString()}] Attempt ${attempt} failed with error: ${lastError}`);
      console.error(`Attempt ${attempt} to send email for order ${order.id} failed:`, lastError);

      if (attempt < maxAttempts) {
        record.deliveryStatus = 'retrying';
        await writeEmailDbAsync(logs);
        // Wait before next attempt
        await new Promise((resolve) => setTimeout(resolve, delayMs * attempt)); // exponential backoff multiplier
      } else {
        record.deliveryStatus = 'failed';
        record.logs.push(`[${new Date().toISOString()}] All ${maxAttempts} attempts failed. Delivery aborted.`);
      }
      attempt++;
    }
  }

  await writeEmailDbAsync(logs);
}

// ENDPOINTS

import crypto, { createHmac, randomBytes, createHash, timingSafeEqual } from 'crypto';

// ==========================================
// AL ZOAL SOVEREIGN AUTHENTICATION SYSTEM API
// ==========================================

async function logActivityAsync(userId: string | null, email: string | null, action: string, ip: string, userAgent: string) {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from('zoal_activity_logs').insert({
      id: crypto.randomUUID(),
      user_id: userId,
      email: email,
      action: action,
      ip: ip,
      user_agent: userAgent,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Error logging activity to Supabase:', err);
  }
}

// Authentication check using Supabase getUser
// DEPRECATED: Moved to backend/security.ts
// async function authenticateRequest(req: any, res: any, next: any) { ... }

// Session validation & profile retrieval
async function handleSessionSync(req: any, res: any) {
  try {
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    let token = req.body?.token || req.query?.token;

    if (headerValue && headerValue.startsWith('Bearer ')) {
      token = headerValue.substring(7);
    }

    if (!token) {
      return res.status(401).json({ error: 'No session token provided.' });
    }

    const profile = await syncSupabaseUser(token);
    if (!profile) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }

    return res.json({
      success: true,
      user: profile
    });
  } catch (error) {
    console.error('Session retrieval error:', error);
    return res.status(500).json({ error: 'Internal server error during session retrieval.' });
  }
}

app.get('/api/auth/session', handleSessionSync);
app.post('/api/auth/session', handleSessionSync);

// Development Configuration & Bypass Verification
app.get('/api/auth/dev-config', (req, res) => {
  return res.json({ devMode: false });
});

// Secure User Promotion API
app.post('/api/admin/promote-user', async (req, res) => {
  try {
    const serviceRoleKey = req.headers['x-service-role-key'];
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;

    let isAuthorized = false;
    let actingUserEmail = 'System / Service Role Key';
    let actingUserId = 'system';

    // 1. Authorize via Service Role Key header directly
    if (serviceRoleKey && serviceRoleKey === process.env.SUPABASE_SERVICE_ROLE_KEY) {
      isAuthorized = true;
    }

    const supabase = getSupabaseClient();
    const serviceSupabase = getServiceSupabaseClient();

    if (!supabase || !serviceSupabase) {
      return res.status(500).json({ error: 'Auth services are not initialized.' });
    }

    // 2. Or authorize if executing user is an Owner or Admin
    if (!isAuthorized && headerValue && headerValue.startsWith('Bearer ')) {
      const token = headerValue.substring(7);
      const { data: { user }, error: userError } = await supabase.auth.getUser(token);
      if (!userError && user) {
        const { data: profile } = await serviceSupabase
          .from('zoal_users')
          .select('role, email')
          .eq('id', user.id)
          .single();
        if (profile && ['owner', 'admin'].includes(profile.role)) {
          isAuthorized = true;
          actingUserEmail = profile.email;
          actingUserId = user.id;
        }
      }
    }

    if (!isAuthorized) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Requires administrative permission or x-service-role-key header.' });
    }

    const { userId, targetRole } = req.body;
    const finalUserId = userId || req.body.user_id || req.body.uuid;
    const finalRole = targetRole || req.body.role;

    if (!finalUserId || !finalRole) {
      return res.status(400).json({ error: 'Missing userId or targetRole in request body.' });
    }

    const validRoles = ['customer', 'staff', 'manager', 'admin', 'owner'];
    if (!validRoles.includes(finalRole)) {
      return res.status(400).json({ error: `Invalid role: ${finalRole}. Supported: ${validRoles.join(', ')}` });
    }

    // Update the target user's role in public.zoal_users
    const { data: updatedProfile, error: updateError } = await serviceSupabase
      .from('zoal_users')
      .update({ role: finalRole })
      .eq('id', finalUserId)
      .select()
      .single();

    if (updateError || !updatedProfile) {
      return res.status(500).json({ error: 'Failed to update user role in public.zoal_users database table.' });
    }

    // Create secure audit log entry
    const auditLogId = 'log_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
    const auditAction = `PROMOTED USER ${finalUserId} to role ${finalRole} by ${actingUserEmail}`;
    
    await serviceSupabase.from('zoal_activity_logs').insert({
      id: auditLogId,
      user_id: actingUserId,
      email: actingUserEmail,
      action: auditAction,
      timestamp: new Date().toISOString(),
      ip: req.ip || '127.0.0.1',
      user_agent: req.headers['user-agent'] || 'backend-service'
    });

    console.log(`🛡️ Audit log created: ${auditAction}`);

    return res.json({
      success: true,
      message: `Successfully promoted user ${finalUserId} to role ${finalRole}.`,
      profile: updatedProfile
    });

  } catch (err: any) {
    console.error('Promotion error:', err);
    return res.status(500).json({ error: 'Internal server error during user promotion.' });
  }
});

// Enterprise Bootstrap Authentication Utility
app.post('/api/system/bootstrap-auth', async (req, res) => {
  try {
    const serviceRoleKey = req.headers['x-service-role-key'];
    if (serviceRoleKey !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Bootstrap requires valid x-service-role-key header.' });
    }

    const serviceSupabase = getServiceSupabaseClient();
    if (!serviceSupabase) {
      return res.status(500).json({ error: 'Supabase Service Role client not available.' });
    }

    const enterpriseAccounts = [
      { email: 'owner@alzoal.com', role: 'owner', password: process.env.INITIAL_OWNER_PASSWORD, firstName: 'Ziad', lastName: 'Owner' },
      { email: 'alzoal3003@gmail.com', role: 'admin', password: process.env.INITIAL_ADMIN_PASSWORD, firstName: 'Abdullah', lastName: 'Admin' },
      { email: 'manager@alzoal.com', role: 'manager', password: process.env.INITIAL_MANAGER_PASSWORD, firstName: 'Ahmed', lastName: 'Manager' },
      { email: 'staff@alzoal.com', role: 'staff', password: process.env.INITIAL_STAFF_PASSWORD, firstName: 'Raed', lastName: 'Staff' }
    ];

    const report: any[] = [];

    // Helper for UUID Migration
    const migrateLegacyId = async (legacyId: string, newUuid: string) => {
      if (legacyId === newUuid) return;
      
      const tablesToUpdate = [
        { table: 'zoal_staff_details', col: 'user_id' },
        { table: 'zoal_orders', col: 'user_id' },
        { table: 'zoal_activity_logs', col: 'user_id' },
        { table: 'zoal_sessions', col: 'user_id' },
        { table: 'zoal_addresses', col: 'user_id' },
        { table: 'zoal_cart_items', col: 'user_id' },
        { table: 'zoal_wishlist', col: 'user_id' },
        { table: 'zoal_product_reviews', col: 'user_id' },
        { table: 'zoal_payment_transactions', col: 'user_id' },
        { table: 'zoal_notifications', col: 'user_id' }
      ];

      for (const t of tablesToUpdate) {
        try {
          await serviceSupabase.from(t.table).update({ [t.col]: newUuid }).eq(t.col, legacyId);
        } catch (e) {
          console.warn(`Migration warning for table ${t.table}:`, e);
        }
      }
    };

    // Fetch existing users
    const { data: userData, error: listError } = await serviceSupabase.auth.admin.listUsers();
    if (listError) throw listError;
    const allAuthUsers = userData.users;

    for (const acc of enterpriseAccounts) {
      if (!acc.password) {
        report.push({ email: acc.email, status: 'SKIPPED', reason: 'Password environment variable missing' });
        continue;
      }

      // PRE-EMPTIVE COLLISION REPAIR: Rename legacy profiles if they exist to avoid Trigger 500 Errors
      const { data: legacyBefore } = await serviceSupabase
        .from('zoal_users')
        .select('id')
        .ilike('email', acc.email)
        .maybeSingle();

      if (legacyBefore && legacyBefore.id.startsWith('USR-')) {
        const tempEmail = `migrating_${Date.now()}_${acc.email}`;
        console.log(`🛡️ Collision Prevention: Renaming legacy ${legacyBefore.id} email to ${tempEmail}`);
        await serviceSupabase.from('zoal_users').update({ email: tempEmail }).eq('id', legacyBefore.id);
      }

      let existingAuth = allAuthUsers.find(u => u.email?.toLowerCase() === acc.email.toLowerCase());
      let userId: string | undefined = existingAuth?.id;

      if (!existingAuth) {
        // Create Auth User
        const { data: newUser, error: createError } = await serviceSupabase.auth.admin.createUser({
          email: acc.email,
          password: acc.password,
          email_confirm: true,
          user_metadata: { first_name: acc.firstName, last_name: acc.lastName, role: acc.role }
        });

        if (createError) {
          // Robust Recovery: Try to fetch user by listing all users and finding the email
          const { data: searchData, error: searchError } = await serviceSupabase.auth.admin.listUsers({
            perPage: 1000
          });
          const recoveredUser = searchData?.users.find(u => u.email?.toLowerCase() === acc.email.toLowerCase());
          
          if (recoveredUser) {
            existingAuth = recoveredUser;
            userId = recoveredUser.id;
            console.log(`✅ Recovered identity via listUsers for ${acc.email}: ${userId}`);
          } else {
            report.push({ 
              email: acc.email, 
              status: 'FAILED', 
              stage: 'auth_creation', 
              error: createError.message || 'Unknown Auth Error',
              rawError: JSON.stringify(createError),
              searchError: searchError ? JSON.stringify(searchError) : undefined
            });
            continue;
          }
        } else {
          existingAuth = newUser.user;
          userId = newUser.user.id;
        }
      }

      if (!userId) {
        report.push({ email: acc.email, status: 'FAILED', stage: 'identity_resolution', error: 'Could not resolve UUID' });
        continue;
      }

      report.push({ email: acc.email, status: existingAuth ? 'VERIFIED' : 'CREATED', stage: 'auth', userId });

      // EXECUTE UUID MIGRATION if legacy identity was found
      if (legacyBefore && legacyBefore.id !== userId) {
        console.log(`🚀 Migrating legacy ID ${legacyBefore.id} to UUID ${userId} for ${acc.email}`);
        await migrateLegacyId(legacyBefore.id, userId);
        
        // Delete the legacy profile (which was renamed to avoid collisions)
        await serviceSupabase.from('zoal_users').delete().eq('id', legacyBefore.id);
        report.push({ email: acc.email, status: 'MIGRATED', legacyId: legacyBefore.id, newId: userId });
      }

      // Sync public.zoal_users with strict safe defaults to prevent NOT NULL violations
      const profilePayload = {
        id: userId,
        email: acc.email.toLowerCase(),
        first_name: acc.firstName || 'User',
        last_name: acc.lastName || '',
        role: acc.role,
        phone: '0000000000', // Ensure a valid string that isn't empty
        password_hash: 'PROTECTED', 
        is_verified: true,
        created_at: new Date().toISOString()
      };

      const { data: profile, error: profileError } = await serviceSupabase
        .from('zoal_users')
        .upsert(profilePayload, { onConflict: 'id' })
        .select()
        .single();

      if (profileError) {
        console.error(`❌ Profile sync failed for ${acc.email}:`, profileError);
        report.push({ 
          email: acc.email, 
          status: 'FAILED', 
          stage: 'profile_sync', 
          error: profileError.message,
          payload_used: profilePayload
        });
        continue;
      }

      report.push({ email: acc.email, status: 'SYNCED', stage: 'profile', userId });

      // Ensure staff details
      await serviceSupabase
        .from('zoal_staff_details')
        .upsert({
          id: `STAFF-${userId.substring(0, 8).toUpperCase()}`,
          user_id: userId,
          department: 'Executive',
          position: acc.role.toUpperCase(),
          employee_id: `EMP-${acc.role.toUpperCase()}-${Math.floor(Math.random() * 1000)}`,
          joining_date: new Date().toISOString().split('T')[0]
        }, { onConflict: 'user_id' });

      // Log activity
      await serviceSupabase.from('zoal_activity_logs').insert({
        id: crypto.randomUUID(),
        user_id: userId,
        email: acc.email,
        action: `Bootstrap: Account synced with role ${acc.role}`,
        timestamp: new Date().toISOString(),
        ip: req.ip || '127.0.0.1',
        user_agent: 'system-bootstrap'
      });
    }

    return res.json({ success: true, report });
  } catch (err: any) {
    console.error('Bootstrap error:', err);
    return res.status(500).json({ error: 'Internal server error during bootstrap.', message: err.message });
  }
});

app.get('/api/system/bootstrap-status', async (req, res) => {
  try {
    const serviceSupabase = getServiceSupabaseClient();
    if (!serviceSupabase) return res.status(500).json({ error: 'Supabase service not available.' });

    const enterpriseEmails = ['owner@alzoal.com', 'alzoal3003@gmail.com', 'manager@alzoal.com', 'staff@alzoal.com'];
    
    const { data: userData } = await serviceSupabase.auth.admin.listUsers();
    const { data: profiles } = await serviceSupabase.from('zoal_users').select('*');

    const authUsers = userData?.users || [];

    const statusReport = enterpriseEmails.map(email => {
      const auth = authUsers.find(u => u.email?.toLowerCase() === email.toLowerCase());
      const profile = profiles?.find(p => p.email?.toLowerCase() === email.toLowerCase());

      return {
        email,
        authExists: !!auth,
        profileExists: !!profile,
        role: profile?.role || 'N/A',
        uuidMatch: (auth && profile) ? auth.id === profile.id : false,
        userId: auth?.id || profile?.id || null
      };
    });

    return res.json({ success: true, status: statusReport });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/system/auth-health - Enterprise Authentication Health & Self-Healing
app.get('/api/system/auth-health', async (req, res) => {
  try {
    const serviceSupabase = getServiceSupabaseClient();
    if (!serviceSupabase) {
      return res.status(500).json({ error: 'Auth service unavailable.' });
    }

    const enterpriseConfigs = [
      { email: 'owner@alzoal.com', role: 'owner', name: 'Ziad Owner' },
      { email: 'alzoal3003@gmail.com', role: 'admin', name: 'Abdullah Admin' },
      { email: 'manager@alzoal.com', role: 'manager', name: 'Ahmed Manager' },
      { email: 'staff@alzoal.com', role: 'staff', name: 'Raed Staff' }
    ];

    const { data: userData } = await serviceSupabase.auth.admin.listUsers();
    const authUsers = userData?.users || [];
    
    const { data: profiles } = await serviceSupabase.from('zoal_users').select('*');
    const { data: staffRecords } = await serviceSupabase.from('zoal_staff_details').select('*');

    const healthReport: any[] = [];
    let totalScore = 0;
    const maxScore = enterpriseConfigs.length * 100;

    for (const config of enterpriseConfigs) {
      const auth = authUsers.find(u => u.email?.toLowerCase() === config.email.toLowerCase());
      const profile = profiles?.find(p => p.email?.toLowerCase() === config.email.toLowerCase());
      const staff = staffRecords?.find(s => s.user_id === auth?.id);

      let accountScore = 0;
      const issues: string[] = [];
      const repairs: string[] = [];

      // 1. Auth Integrity
      if (auth) {
        accountScore += 25;
      } else {
        issues.push('Missing from auth.users');
      }

      // 2. Profile Integrity & Self-Healing
      if (auth && !profile) {
        issues.push('Profile missing in zoal_users');
        // REPAIR: Create missing profile
        const { error: repairError } = await serviceSupabase.from('zoal_users').insert({
          id: auth.id,
          email: config.email,
          first_name: config.name.split(' ')[0],
          last_name: config.name.split(' ')[1] || '',
          role: config.role,
          is_verified: true,
          created_at: new Date().toISOString()
        });
        if (!repairError) repairs.push('Created missing profile');
      } else if (profile) {
        accountScore += 25;
        // Verify Role Match
        if (profile.role !== config.role) {
          issues.push(`Role mismatch: found ${profile.role}, expected ${config.role}`);
          // REPAIR: Update role
          await serviceSupabase.from('zoal_users').update({ role: config.role }).eq('id', profile.id);
          repairs.push(`Repaired role to ${config.role}`);
        } else {
          accountScore += 25;
        }
      }

      // 3. UUID Match
      if (auth && profile && auth.id === profile.id) {
        accountScore += 10;
      } else if (auth && profile) {
        issues.push('UUID Mapping Mismatch');
      }

      // 4. Staff Records & Self-Healing
      if (auth && !staff) {
        issues.push('Missing zoal_staff_details');
        // REPAIR: Create staff details
        await serviceSupabase.from('zoal_staff_details').insert({
          id: `STAFF-HEAL-${auth.id.substring(0, 6)}`,
          user_id: auth.id,
          department: 'Operations',
          position: config.role.toUpperCase(),
          employee_id: `EMP-${config.role.toUpperCase()}-${Math.floor(Math.random() * 999)}`,
          joining_date: new Date().toISOString().split('T')[0]
        });
        repairs.push('Created missing staff details');
      } else if (staff) {
        accountScore += 15;
      }

      totalScore += accountScore;

      healthReport.push({
        email: config.email,
        expectedRole: config.role,
        authExists: !!auth,
        profileExists: !!profile,
        staffExists: !!staff,
        score: accountScore,
        dashboardAccess: ['owner', 'admin', 'manager'].includes(config.role) ? '/admin' : '/dashboard',
        issues,
        repairs
      });
    }

    const overallScore = Math.round((totalScore / maxScore) * 100);

    return res.json({
      success: true,
      timestamp: new Date().toISOString(),
      healthScore: `${overallScore}%`,
      status: overallScore >= 90 ? 'OPTIMAL' : overallScore >= 70 ? 'STABLE' : 'CRITICAL',
      system: {
        rbac: 'VERIFIED',
        sessionSync: 'ACTIVE',
        jwtValidation: 'ENFORCED',
        profileRecovery: 'AUTO-HEALING'
      },
      accounts: healthReport
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Self-healing diagnostic failed', message: err.message });
  }
});

// Change Password (Authenticated User)
app.post('/api/auth/change-password', authenticateRequest, async (req: any, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword) {
      return res.status(400).json({ error: 'Current password is required.' });
    }
    if (!newPassword) {
      return res.status(400).json({ error: 'New password is required.' });
    }

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({
        error: 'New password must be at least 8 characters long, contain at least one uppercase letter, one number, and one special character.'
      });
    }

    const accessToken = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
    if (!accessToken || !anonKey) {
      return res.status(500).json({ error: 'Supabase authentication configuration is unavailable.' });
    }

    // Supabase supports current_password verification in updateUser; bind the auth client to the
    // already-authenticated request token so the password check is performed by Auth.
    const authClient = createClient(getCleanSupabaseUrl(), anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } }
    });

    const { error } = await authClient.auth.updateUser({
      current_password: currentPassword,
      password: newPassword
    });

    if (error) {
      return res.status(400).json({ error: 'Current password is incorrect or the password change was rejected.' });
    }

    await logActivityAsync(req.user.id, req.user.email, 'PASSWORD_CHANGED', req.ip || '', req.headers['user-agent'] || '');

    return res.json({
      success: true,
      message: 'Password updated successfully!'
    });
  } catch (error: any) {
    console.error('Password change error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error during password change.' });
  }
});

// Update Profile & Saved Addresses
app.post('/api/auth/update-profile', authenticateRequest, async (req: any, res) => {
  try {
    const { firstName, lastName, phone, addresses } = req.body;
    const supabase = getSupabaseClient();
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client not initialized.' });
    }

    const updateData: any = {};
    if (firstName !== undefined) updateData.first_name = firstName.trim();
    if (lastName !== undefined) updateData.last_name = lastName.trim();
    if (phone !== undefined) updateData.phone = phone.trim();
    if (addresses !== undefined) updateData.addresses = addresses;

    const { error } = await supabase
      .from('zoal_users')
      .update(updateData)
      .eq('id', req.user.id);

    if (error) throw error;

    await logActivityAsync(req.user.id, req.user.email, 'PROFILE_UPDATED', req.ip || '', req.headers['user-agent'] || '');

    // Get updated row
    const { data: updatedProfile, error: selectError } = await supabase
      .from('zoal_users')
      .select('*')
      .eq('id', req.user.id)
      .single();

    if (selectError || !updatedProfile) {
      throw selectError || new Error('Failed to retrieve updated profile');
    }

    return res.json({
      success: true,
      message: 'Profile updated successfully!',
      user: {
        id: updatedProfile.id,
        email: updatedProfile.email,
        firstName: updatedProfile.first_name,
        lastName: updatedProfile.last_name,
        name: `${updatedProfile.first_name} ${updatedProfile.last_name}`,
        phone: updatedProfile.phone,
        role: updatedProfile.role,
        isVerified: updatedProfile.is_verified,
        addresses: updatedProfile.addresses || []
      }
    });
  } catch (error: any) {
    console.error('Profile update error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error during profile update.' });
  }
});

// Fetch Activity Logs (Admin only)
app.get('/api/auth/activity-logs', authenticateRequest, requireRole(['admin']), async (req: any, res) => {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client not initialized.' });
    }

    const { data: logs, error } = await supabase
      .from('zoal_activity_logs')
      .select('*')
      .order('timestamp', { ascending: false });

    if (error) throw error;

    return res.json(logs || []);
  } catch (error: any) {
    console.error('Error fetching activity logs:', error);
    return res.status(500).json({ error: 'Internal server error retrieving logs.' });
  }
});

// ---------------------------------------------------------------------------
// STAFF DASHBOARD AUTHORITATIVE ORDER + STAFF CONTRACT
// ---------------------------------------------------------------------------

// GET /api/orders — authoritative staff/admin order roster.
app.get('/api/orders', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), async (req: any, res) => {
  try {
    const supabase = getServiceSupabaseClient();
    if (!supabase) return res.status(503).json({ error: 'Database connection unavailable.' });

    const requestedLimit = Number(req.query.limit);
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.floor(requestedLimit), 1), 100) : 100;
    const requestedPage = Number(req.query.page);
    const page = Number.isFinite(requestedPage) ? Math.max(Math.floor(requestedPage), 1) : 1;
    const offset = (page - 1) * limit;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    let query = supabase.from('zoal_orders').select('*', { count: 'exact' });
    if (status) query = query.eq('status', status);
    query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

    const { data: orders, error, count } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const rows = orders || [];
    const orderIds = rows.map((order: any) => order.id).filter(Boolean);
    let items: any[] = [];
    if (orderIds.length > 0) {
      const { data: itemRows, error: itemsError } = await supabase
        .from('zoal_order_items')
        .select('order_id, product_id, quantity, unit_price, total_price')
        .in('order_id', orderIds);
      if (itemsError) return res.status(500).json({ error: itemsError.message });
      items = itemRows || [];
    }

    const itemsByOrder = new Map<string, any[]>();
    for (const item of items) {
      const key = String(item.order_id);
      const list = itemsByOrder.get(key) || [];
      list.push(item);
      itemsByOrder.set(key, list);
    }

    const enrichedOrders = rows.map((order: any) => ({
      ...order,
      items: itemsByOrder.get(String(order.id)) || []
    }));

    return res.json({
      orders: enrichedOrders,
      data: { orders: enrichedOrders },
      pagination: {
        page,
        limit,
        totalItems: count || 0,
        totalPages: Math.ceil((count || 0) / limit)
      }
    });
  } catch (error: any) {
    console.error('GET /api/orders error:', error);
    return res.status(500).json({ error: 'Failed to load authoritative orders.' });
  }
});

// GET /api/staff — authoritative staff roster.
app.get('/api/staff', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), async (req: any, res) => {
  try {
    const supabase = getServiceSupabaseClient();
    if (!supabase) return res.status(503).json({ error: 'Database connection unavailable.' });

    const { data, error } = await supabase
      .from('zoal_users')
      .select('id, first_name, last_name, email, role')
      .in('role', ['staff', 'admin', 'owner', 'manager']);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ data: data || [] });
  } catch (error: any) {
    console.error('GET /api/staff error:', error);
    return res.status(500).json({ error: 'Failed to load staff roster.' });
  }
});

// PUT /api/staff — authoritative order status/assignment/notes mutation.
app.put('/api/staff', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), async (req: any, res) => {
  try {
    const body = req.body || {};
    const orderId = String(body.orderId || '').trim();
    if (!orderId) return res.status(400).json({ error: 'orderId is required.' });

    const supabase = getServiceSupabaseClient();
    if (!supabase) return res.status(503).json({ error: 'Database connection unavailable.' });

    const statusMap: Record<string, string> = {
      pending: 'pending', Pending: 'pending',
      confirmed: 'processing', Confirmed: 'processing',
      processing: 'processing', Processing: 'processing', Preparing: 'processing',
      packed: 'processing', Packed: 'processing',
      'ready for shipping': 'processing', 'Ready for Shipping': 'processing',
      shipped: 'shipped', Shipped: 'shipped',
      'out for delivery': 'shipped', 'Out for Delivery': 'shipped',
      delivered: 'delivered', Delivered: 'delivered', Completed: 'delivered',
      cancelled: 'cancelled', Cancelled: 'cancelled',
      refunded: 'refunded', 'Refund Completed': 'refunded',
      failed: 'failed', Failed: 'failed'
    };

    const updateFields: Record<string, any> = {};
    if (typeof body.status === 'string' && body.status.trim()) {
      const normalized = statusMap[body.status.trim()] || statusMap[body.status.trim().toLowerCase()];
      if (!normalized) return res.status(400).json({ error: 'Invalid status value.' });
      updateFields.status = normalized;
      if (normalized === 'delivered') updateFields.payment_status = 'paid';
      if (normalized === 'refunded') updateFields.payment_status = 'refunded';
    }

    if (typeof body.trackingNumber === 'string') updateFields.tracking_number = body.trackingNumber.trim() || null;

    if (Object.prototype.hasOwnProperty.call(body, 'assignedStaffId')) {
      const staffId = body.assignedStaffId ? String(body.assignedStaffId).trim() : '';
      if (staffId) {
        const { data: member, error: memberError } = await supabase
          .from('zoal_users')
          .select('id, first_name, last_name, email, role')
          .eq('id', staffId)
          .in('role', ['staff', 'admin', 'owner', 'manager'])
          .maybeSingle();
        if (memberError) return res.status(500).json({ error: memberError.message });
        if (!member) return res.status(400).json({ error: 'Assigned staff member not found or not authorized.' });
        updateFields.assigned_staff_id = member.id;
        updateFields.assigned_staff_name = [member.first_name, member.last_name].filter(Boolean).join(' ') || member.email;
      } else {
        updateFields.assigned_staff_id = null;
        updateFields.assigned_staff_name = null;
      }
    }

    if (typeof body.assignedStaffName === 'string' && !Object.prototype.hasOwnProperty.call(body, 'assignedStaffId')) {
      const name = body.assignedStaffName.trim();
      if (!name) {
        updateFields.assigned_staff_id = null;
        updateFields.assigned_staff_name = null;
      } else {
        const { data: members, error: membersError } = await supabase
          .from('zoal_users')
          .select('id, first_name, last_name, email, role')
          .in('role', ['staff', 'admin', 'owner', 'manager']);
        if (membersError) return res.status(500).json({ error: membersError.message });
        const match = (members || []).find((member: any) => {
          const fullName = [member.first_name, member.last_name].filter(Boolean).join(' ').trim();
          return fullName.toLowerCase() === name.toLowerCase() || String(member.email || '').toLowerCase() === name.toLowerCase();
        });
        if (!match) return res.status(400).json({ error: 'Assigned staff member not found.' });
        updateFields.assigned_staff_id = match.id;
        updateFields.assigned_staff_name = [match.first_name, match.last_name].filter(Boolean).join(' ') || match.email;
      }
    }

    for (const [inputKey, dbKey] of [
      ['adminNotes', 'admin_notes'],
      ['staffNotes', 'staff_notes'],
      ['customerNotes', 'customer_notes']
    ] as const) {
      if (typeof body[inputKey] === 'string') updateFields[dbKey] = body[inputKey];
    }

    if (Object.keys(updateFields).length === 0) return res.status(400).json({ error: 'No mutable order fields supplied.' });
    updateFields.updated_at = new Date().toISOString();

    const { data: updatedOrder, error: updateError } = await supabase
      .from('zoal_orders')
      .update(updateFields)
      .eq('id', orderId)
      .select()
      .single();

    if (updateError) return res.status(500).json({ error: updateError.message });

    await supabase.from('zoal_activity_logs').insert({
      id: crypto.randomUUID(),
      user_id: req.user.id,
      email: req.user.email,
      action: `Updated order ${orderId}: ${Object.keys(updateFields).filter((key) => key !== 'updated_at').join(', ')}`,
      resource_type: 'order',
      resource_id: orderId,
      metadata: { fields: Object.keys(updateFields).filter((key) => key !== 'updated_at') }
    });

    return res.json({ data: updatedOrder, order: updatedOrder });
  } catch (error: any) {
    console.error('PUT /api/staff error:', error);
    return res.status(500).json({ error: 'Failed to persist staff order operation.' });
  }
});

// Get Email history logs
app.get('/api/orders/email-history', authenticateRequest, requireRole(['admin']), async (req, res) => {
  const logs = await readEmailDbAsync();
  res.json(logs);
});

// Create a new order in Supabase
app.post('/api/orders/create', optionalAuthenticate, async (req: any, res: any) => {
  const { order, termsAccepted: directTermsAccepted } = req.body || {};
  if (!order || !order.id || !Array.isArray(order.items) || order.items.length === 0) {
    return res.status(400).json({ error: 'Invalid order structure.' });
  }

  const isTermsAccepted =
    order.termsAccepted === true ||
    order.terms_accepted === true ||
    directTermsAccepted === true ||
    req.body.terms_accepted === true;
  if (!isTermsAccepted) {
    return res.status(400).json({ error: 'Explicit acceptance of the Terms & Conditions is required before order submission.' });
  }

  const termsAcceptedVersionId = await legalModule.getPublishedTermsVersionId();
  if (!termsAcceptedVersionId) {
    return res.status(503).json({ error: 'Active published Terms & Conditions document not found. Order creation cannot proceed.' });
  }

  const resolvedCustomerId = req.user?.id || null;
  const supabase = getSupabaseClient();
  if (!supabase) {
    return res.status(503).json({ error: 'Order persistence service is unavailable.' });
  }

  try {
    const { data: existingOrder, error: existingOrderError } = await supabase
      .from('zoal_orders')
      .select('id, customer_id, status, payment_status, terms_accepted_version_id')
      .eq('id', order.id)
      .maybeSingle();

    if (existingOrderError) throw existingOrderError;

    if (!existingOrder) {
      return res.status(409).json({
        error: 'Order must be created through the canonical atomic checkout flow before finalization.'
      });
    }

    if (existingOrder.customer_id && existingOrder.customer_id !== resolvedCustomerId) {
      return res.status(403).json({ error: 'You do not have permission to finalize this order.' });
    }

    const terminalStatuses = new Set(['cancelled', 'failed']);
    if (terminalStatuses.has(String(existingOrder.status).toLowerCase())) {
      return res.status(409).json({ error: 'This order is no longer available for finalization.' });
    }

    if (existingOrder.terms_accepted_version_id && existingOrder.terms_accepted_version_id !== termsAcceptedVersionId) {
      return res.status(409).json({ error: 'The accepted Terms & Conditions version no longer matches the active version.' });
    }

    return res.json({
      success: true,
      persisted: true,
      idempotent: true,
      orderId: existingOrder.id
    });
  } catch (err: any) {
    console.error('❌ Error finalizing order:', err.message || err);
    return res.status(500).json({ error: 'Failed to finalize order.' });
  }
});

// ==========================================
// MOYASAR ENTERPRISE PAYMENT ARCHITECTURE API
// ==========================================

// Helper to look up product price from database or clean in-memory defaults (Phase 7)
async function getProductPriceAndDetails(productId: string): Promise<{ price: number; name: string } | null> {
  // Read-only lookup on the shared pool. Checkout writes keep their own dedicated
  // connections so no transaction state can leak between requests.
  const rows = await queryRead<any>(
    `SELECT price, name, data FROM zoal_supabase_products
     WHERE (id = $1 OR friendly_id = $2)
       AND COALESCE(is_active, TRUE) = TRUE
       AND LOWER(COALESCE(data->>'status', 'Published')) NOT IN ('draft', 'hidden', 'archived', 'scheduled')`,
    [productId, productId]
  );
  if (rows && rows.length > 0) {
    const row = rows[0];
    let price = Number(row.price);
    if (!price && row.data && row.data.price) {
      price = Number(row.data.price);
    }
    return { price: price || 0, name: row.name };
  }

  // Fallback to memory configuration matching exact store pricing
  const cleanId = productId.replace(/^p0000000-0000-0000-0000-00000000000/, 'p')
                            .replace(/^c0000000-0000-0000-0000-00000000000/, 'c')
                            .replace(/^m0000000-0000-0000-0000-00000000000/, 'm')
                            .replace(/^f0000000-0000-0000-0000-00000000000/, 'f')
                            .replace(/^b0000000-0000-0000-0000-00000000000/, 'b');
  const prod = PRODUCTS.find(p => p.id === productId || p.id === cleanId);
  if (prod) {
    const mockPrices: Record<string, number> = {
      'c1': 45, 'c2': 40, 'c3': 35,
      'b1': 25, 'b2': 30, 'b3': 30,
      'm1': 75, 'm2': 110, 'm3': 45,
      'f1': 1850, 'f2': 2200, 'f3': 150,
      'p1': 350, 'p2': 420, 'p3': 380
    };
    const price = mockPrices[prod.id] || Number(prod.price) || 45;
    return { price, name: prod.name };
  }
  return null;
}

// Helper to validate and calculate order totals server-side (Phase 7 & 11)
async function calculateOrderTotalServerSide(items: any[], couponCode?: string, shippingId?: string) {
  const isProd = process.env.NODE_ENV === 'production';
  let subtotal = 0;
  for (const item of items) {
    const details = await getProductPriceAndDetails(item.productId || item.product_id || item.id);
    if (isProd && !details) {
      throw new Error(`Product ${item.name || item.productId || 'unknown'} is not available in our catalog.`);
    }
    const price = details ? details.price : (Number(item.price) || 45);
    const qty = Math.max(1, Number(item.quantity || 1));
    subtotal += price * qty;
  }

  // Determine shipping cost
  let shippingCost = 0;
  if (shippingId) {
    shippingCost = shippingId === 'free' ? 0 : 35;
  } else {
    shippingCost = subtotal >= 500 ? 0 : 35; // Free shipping above 500 SAR
  }

  // Handle coupon discount
  let discountAmount = 0;
  if (couponCode && typeof couponCode === 'string') {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: coupon } = await supabase
        .from('zoal_coupons')
        .select('*')
        .ilike('code', couponCode.trim())
        .eq('is_active', true)
        .maybeSingle();

      if (coupon) {
        const now = new Date();
        const start = coupon.start_date ? new Date(coupon.start_date) : null;
        const end = coupon.expiration_date ? new Date(coupon.expiration_date) : null;
        const isDateValid = (!start || now >= start) && (!end || now <= end);
        const isAmountValid = subtotal >= Number(coupon.min_order_amount || 0);

        if (isDateValid && isAmountValid) {
          if (coupon.discount_type === 'percentage') {
            discountAmount = (subtotal * Number(coupon.discount_value)) / 100;
            if (coupon.max_discount_amount) {
              discountAmount = Math.min(discountAmount, Number(coupon.max_discount_amount));
            }
          } else {
            discountAmount = Number(coupon.discount_value);
          }
          discountAmount = Math.min(discountAmount, subtotal);
        } else {
          if (isProd) {
            throw new Error('This coupon code is not applicable to your order.');
          }
        }
      } else {
        if (isProd) {
          throw new Error('Invalid or inactive coupon code.');
        }
        // Fallback for default codes in development
        if (couponCode.toUpperCase() === 'ZOAL10') {
          discountAmount = parseFloat((subtotal * 0.10).toFixed(2));
        } else if (couponCode.toUpperCase() === 'WELCOME' || couponCode.toUpperCase() === 'ZOALGOLD') {
          discountAmount = 50;
        }
      }
    } else {
      if (isProd) {
        throw new Error('Coupon validation service is currently unavailable.');
      }
      if (couponCode.toUpperCase() === 'ZOAL10') {
        discountAmount = parseFloat((subtotal * 0.10).toFixed(2));
      } else if (couponCode.toUpperCase() === 'WELCOME' || couponCode.toUpperCase() === 'ZOALGOLD') {
        discountAmount = 50;
      }
    }
  }

  // 15% VAT in Saudi Arabia (standard VAT on taxable subtotal)
  const taxableSubtotal = Math.max(0, subtotal - discountAmount);
  const vatRate = 0.15;
  const taxAmount = parseFloat((taxableSubtotal * vatRate).toFixed(2));

  const totalAmount = parseFloat((taxableSubtotal + shippingCost + taxAmount).toFixed(2));

  return {
    subtotal,
    discountAmount,
    shippingCost,
    taxAmount,
    totalAmount
  };
}

// Helper to trigger elegant HTML order email confirmations
async function triggerOrderConfirmationEmail(order: any) {
  const emailLogId = 'email-' + Math.random().toString(36).substring(2, 11);
  const newLog: EmailLog = {
    id: emailLogId,
    orderId: order.id,
    customerName: order.customerName,
    customerEmail: order.email,
    orderDate: order.date || new Date().toISOString().substring(0, 10),
    totalAmount: order.total,
    deliveryStatus: 'retrying',
    attemptsCount: 0,
    lastAttemptAt: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Initiated via payment confirmation flow.`],
    orderData: order
  };

  const logs = await readEmailDbAsync();
  logs.push(newLog);
  await writeEmailDbAsync(logs);

  sendEmailWithRetry(order, emailLogId).catch(err => {
    console.error('Asynchronous email trigger failed:', err);
  });
}

// Helper to trigger elegant HTML payment success email (Phase 13)
async function triggerPaymentSuccessEmail(order: any) {
  const emailLogId = 'email-' + Math.random().toString(36).substring(2, 11);
  const newLog: EmailLog = {
    id: emailLogId,
    orderId: order.id,
    customerName: order.customerName,
    customerEmail: order.email,
    orderDate: order.date || new Date().toISOString().substring(0, 10),
    totalAmount: order.total,
    deliveryStatus: 'retrying',
    attemptsCount: 0,
    lastAttemptAt: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Initiated via payment success event.`],
    orderData: order
  };

  const logs = await readEmailDbAsync();
  logs.push(newLog);
  await writeEmailDbAsync(logs);

  sendEmailWithRetry(order, emailLogId, 3, 2000, 'payment_success').catch(err => {
    console.error('Asynchronous payment success email trigger failed:', err);
  });
}

// Helper to trigger elegant HTML payment failed email (Phase 13)
async function triggerPaymentFailedEmail(order: any) {
  const emailLogId = 'email-' + Math.random().toString(36).substring(2, 11);
  const newLog: EmailLog = {
    id: emailLogId,
    orderId: order.id,
    customerName: order.customerName,
    customerEmail: order.email,
    orderDate: order.date || new Date().toISOString().substring(0, 10),
    totalAmount: order.total,
    deliveryStatus: 'retrying',
    attemptsCount: 0,
    lastAttemptAt: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Initiated via payment failed event.`],
    orderData: order
  };

  const logs = await readEmailDbAsync();
  logs.push(newLog);
  await writeEmailDbAsync(logs);

  sendEmailWithRetry(order, emailLogId, 3, 2000, 'payment_failed').catch(err => {
    console.error('Asynchronous payment failed email trigger failed:', err);
  });
}

// Helper to trigger elegant HTML refund confirmation email (Phase 13)
async function triggerRefundCompletedEmail(order: any) {
  const emailLogId = 'email-' + Math.random().toString(36).substring(2, 11);
  const newLog: EmailLog = {
    id: emailLogId,
    orderId: order.id,
    customerName: order.customerName,
    customerEmail: order.email,
    orderDate: order.date || new Date().toISOString().substring(0, 10),
    totalAmount: order.total,
    deliveryStatus: 'retrying',
    attemptsCount: 0,
    lastAttemptAt: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Initiated via refund event.`],
    orderData: order
  };

  const logs = await readEmailDbAsync();
  logs.push(newLog);
  await writeEmailDbAsync(logs);

  sendEmailWithRetry(order, emailLogId, 3, 2000, 'refund').catch(err => {
    console.error('Asynchronous refund email trigger failed:', err);
  });
}

// Helper to trigger elegant HTML tax invoice generation email (Phase 13)
async function triggerInvoiceGeneratedEmail(order: any) {
  const emailLogId = 'email-' + Math.random().toString(36).substring(2, 11);
  const newLog: EmailLog = {
    id: emailLogId,
    orderId: order.id,
    customerName: order.customerName,
    customerEmail: order.email,
    orderDate: order.date || new Date().toISOString().substring(0, 10),
    totalAmount: order.total,
    deliveryStatus: 'retrying',
    attemptsCount: 0,
    lastAttemptAt: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Initiated via tax invoice generation event.`],
    orderData: order
  };

  const logs = await readEmailDbAsync();
  logs.push(newLog);
  await writeEmailDbAsync(logs);

  sendEmailWithRetry(order, emailLogId, 3, 2000, 'invoice').catch(err => {
    console.error('Asynchronous invoice generated email trigger failed:', err);
  });
}

// Global Order Expiry Checker (request-driven / cron-triggered, serverless-safe)
// Uses a single PostgreSQL transaction per expired order so order/payment/reservation
// cannot be left in a partially-updated state.
export async function expireUnpaidOrders(): Promise<number> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return 0;

  const client = new Client({ connectionString, ssl: pgSslOptions() });
  let expiredCount = 0;
  try {
    await client.connect();
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const candidates = await client.query(
      `SELECT id FROM zoal_orders
       WHERE status IN ('draft', 'pending_payment')
         AND payment_status = 'unpaid'
         AND created_at < $1
       FOR UPDATE SKIP LOCKED`,
      [fifteenMinutesAgo]
    );

    for (const row of candidates.rows) {
      await client.query('BEGIN');
      try {
        const orderRes = await client.query(
          `SELECT id, status, payment_status
             FROM zoal_orders
            WHERE id = $1
            FOR UPDATE`,
          [row.id]
        );
        const order = orderRes.rows[0];
        if (!order || !['draft', 'pending_payment'].includes(order.status) || order.payment_status !== 'unpaid') {
          await client.query('ROLLBACK');
          continue;
        }

        await client.query(
          `SELECT public.release_order_inventory($1, $2)`,
          [row.id, 'payment_timeout']
        );
        await client.query(
          `UPDATE zoal_orders
              SET status = 'failed',
                  payment_status = 'failed',
                  updated_at = NOW(),
                  notes = COALESCE(notes, '') || ' [System: Order expired after 15 mins payment timeout. Stock released.]'
            WHERE id = $1`,
          [row.id]
        );
        await client.query(
          `UPDATE zoal_payment_transactions
              SET payment_status = 'failed',
                  metadata = COALESCE(metadata, '{}'::jsonb) || '{"expired": true}'::jsonb,
                  updated_at = NOW()
            WHERE order_id = $1
              AND payment_status IN ('initiated', 'pending', 'unpaid')`,
          [row.id]
        );
        await client.query('COMMIT');
        expiredCount += 1;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Failed to atomically expire order:', row.id, error);
      }
    }
    return expiredCount;
  } catch (err) {
    console.error('Error in order expiration task:', err);
    return expiredCount;
  } finally {
    await client.end().catch(() => {});
  }
}

app.get('/api/orders/cron/expire-unpaid', async (req, res) => {
  const configuredSecret = process.env.CRON_SECRET;
  if (!configuredSecret) {
    return res.status(503).json({ error: 'Cron endpoint is not configured.' });
  }
  const authHeader = req.headers.authorization || req.headers.Authorization;
  const providedSecret =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7)
      : req.headers['x-cron-secret'];
  if (!providedSecret || providedSecret !== configuredSecret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const expiredCount = await expireUnpaidOrders();
  return res.json({ success: true, expiredCount });
});

// 1. Create Payment Session
app.post('/api/payments/create', authenticateRequest, async (_req, res) => {
  return res.status(503).json({
    error: 'Payment gateway is not enabled. Checkout payment processing is unavailable until Moyasar is configured and explicitly enabled.'
  });
});

// 2. Verify Payment Result
app.post('/api/payments/verify', authenticateRequest, async (_req, res) => {
  return res.status(503).json({
    error: 'Payment gateway is not enabled. Payment verification is unavailable until Moyasar is configured and explicitly enabled.'
  });
});

// 3. Moyasar Webhook Receiver (Phase 6 & Idempotent Processing)
app.post('/api/payments/webhook', async (_req, res) => {
  return res.status(503).json({
    error: 'Payment gateway is not enabled. Webhook processing is unavailable until Moyasar is configured and explicitly enabled.'
  });
});

// 4. Secure Payment Refund API
app.post('/api/payments/refund', authenticateRequest, requireRole(['admin', 'manager']), async (_req, res) => {
  return res.status(503).json({
    error: 'Payment gateway is not enabled. Refund processing is unavailable until Moyasar is configured and explicitly enabled.'
  });
});

// 5. Secure Manual Order Cancellation API
const handleManualOrderCancel = async (req: any, res: any) => {
  const orderId = req.params.id || req.body.orderId;
  const reason = req.body.reason || 'Manual cancellation by authorized staff';

  if (!orderId) {
    return res.status(400).json({ error: 'Order ID is required for cancellation.' });
  }

  const supabase = getServiceSupabaseClient();
  const connectionString = process.env.DATABASE_URL;

  try {
    if (connectionString) {
      const client = new Client({ connectionString, ssl: pgSslOptions() });
      await client.connect();
      try {
        await client.query('BEGIN');

        const orderRes = await client.query(
          `SELECT id, status, payment_status, notes FROM zoal_orders WHERE id = $1 FOR UPDATE`,
          [orderId]
        );
        if (orderRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ error: `Order ${orderId} not found.` });
        }

        const order = orderRes.rows[0];
        const currentStatus = (order.status || '').toLowerCase();
        const currentPaymentStatus = (order.payment_status || '').toLowerCase();

        if (currentStatus === 'cancelled' || currentPaymentStatus === 'cancelled') {
          await client.query('ROLLBACK');
          return res.json({
            success: true,
            alreadyCancelled: true,
            orderId,
            status: 'cancelled',
            message: 'Order is already cancelled. No inventory mutation performed.'
          });
        }

        const cancelNote = ` [Manual Cancellation: ${reason}]`;
        const isPaid = currentPaymentStatus === 'paid' || currentStatus === 'processing' || currentStatus === 'shipped' || currentStatus === 'delivered' || currentStatus === 'completed';

        const updateOrderRes = await client.query(
          `UPDATE zoal_orders
           SET status = 'cancelled', payment_status = $1, notes = COALESCE(notes, '') || $2, updated_at = NOW()
           WHERE id = $3 AND status != 'cancelled'
           RETURNING id`,
          [isPaid ? 'refunded' : 'failed', cancelNote, orderId]
        );
        if (updateOrderRes.rowCount === 0) {
          await client.query('ROLLBACK');
          return res.json({
            success: true,
            alreadyCancelled: true,
            orderId,
            message: 'Order is already cancelled.'
          });
        }

        if (isPaid) {
          await client.query(
            `UPDATE zoal_payment_transactions
             SET payment_status = 'refunded', refund_reason = $1, updated_at = NOW()
             WHERE order_id = $2 AND payment_status = 'paid'`,
            [reason, orderId]
          );
          await client.query(`SELECT public.restock_paid_order_inventory($1, $2)`, [orderId, reason]);
          await client.query('COMMIT');
          return res.json({
            success: true,
            orderId,
            status: 'cancelled',
            paymentStatus: 'refunded',
            inventoryAction: 'physical_stock_restocked',
            message: 'Paid order cancelled successfully. Physical inventory restored.'
          });
        } else {
          await client.query(
            `UPDATE zoal_payment_transactions
             SET payment_status = 'failed', updated_at = NOW()
             WHERE order_id = $1 AND payment_status IN ('initiated', 'pending', 'unpaid', 'failed')`,
            [orderId]
          );
          await client.query(`SELECT public.release_order_inventory($1, $2)`, [orderId, reason]);
          await client.query('COMMIT');
          return res.json({
            success: true,
            orderId,
            status: 'cancelled',
            paymentStatus: 'failed',
            inventoryAction: 'reserved_stock_released',
            message: 'Unpaid order cancelled successfully. Reserved inventory released.'
          });
        }
      } catch (err: any) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        await client.end().catch(() => {});
      }
    }

    if (!supabase) {
      return res.status(503).json({ error: 'Database service-role client unavailable.' });
    }

    const { data: order } = await supabase
      .from('zoal_orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    if ((order.status || '').toLowerCase() === 'cancelled' || (order.payment_status || '').toLowerCase() === 'cancelled') {
      return res.json({
        success: true,
        alreadyCancelled: true,
        orderId,
        status: 'cancelled',
        message: 'Order is already cancelled.'
      });
    }

    const isPaid = (order.payment_status || '').toLowerCase() === 'paid';
    const cancelNote = ` [Manual Cancellation: ${reason}]`;

    await supabase
      .from('zoal_orders')
      .update({
        status: 'cancelled',
        payment_status: isPaid ? 'refunded' : 'cancelled',
        notes: (order.notes || '') + cancelNote,
        updated_at: new Date().toISOString()
      })
      .eq('id', orderId);

    const rpcName = isPaid ? 'restock_paid_order_inventory' : 'release_order_inventory';
    const { error: invRpcError } = await supabase.rpc(rpcName, { p_order_id: orderId, p_reason: reason });
    if (invRpcError) {
      throw invRpcError;
    }

    return res.json({
      success: true,
      orderId,
      status: 'cancelled',
      paymentStatus: isPaid ? 'refunded' : 'cancelled',
      message: 'Order cancelled successfully.'
    });
  } catch (err: any) {
    console.error('Error cancelling order:', err);
    return res.status(500).json({ error: err.message || 'Failed to cancel order.' });
  }
};

app.post('/api/orders/:id/cancel', authenticateRequest, requireRole(['admin', 'manager', 'staff']), handleManualOrderCancel);
app.post('/api/orders/cancel', authenticateRequest, requireRole(['admin', 'manager', 'staff']), handleManualOrderCancel);

// Enterprise AI Product Intelligence Optimization
app.post('/api/gemini/generate-product-intel', async (req, res) => {
  const { name, category, subcategory, description, productType, brand } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Product name is required.' });
  }

  // Construct our specialized prompt
  const prompt = `You are an elite enterprise product intelligence copywriter for AL ZOAL, a luxury boutique platform in Saudi Arabia.
Your job is to generate highly optimized, high-end, premium copywriting and SEO elements for this product.

Product Details:
- Name: ${name}
- Category: ${category || 'Specialty'} ${subcategory ? `(${subcategory})` : ''}
- Product Type: ${productType || 'Coffee'}
- Brand: ${brand || 'AL ZOAL'}
- Existing Description: ${description || 'No existing description'}

Generate the following fields in the requested JSON structure:
1. aiProductSummary: A highly compelling, luxury-oriented description of the product, rich in narrative.
2. aiSeoSuggestions: Suggested SEO Title, Meta Description, and primary keywords optimized for Saudi and GCC markets.
3. aiTranslationAr: A pristine, elegant Arabic translation of the description, written in premium boutique copy style.
4. aiTranslationEn: A pristine, elegant English translation of the description.
5. aiTags: Comma-separated list of 5-8 highly relevant descriptive tags (e.g., 'premium, yemeni, haraz, organic').
6. aiAltText: Suggest descriptive, high-quality ALT text for the product image.
7. aiSearchOptimization: Comma-separated search optimization keywords for indices.
8. aiRelatedProducts: An AI recommendation of related products or categories that pair well.
9. aiProductRecommendation: Pairing suggestions or customer lifestyle recommendations for this product.`;

  const fallbackData = {
    aiProductSummary: `Artisanal boutique curation: "${name}" represents the pinnacle of handcrafted Saudi quality. Roasted to bring out deep organic notes of sweetness, custom packed with absolute freshness.`,
    aiSeoSuggestions: `Primary Keyword: "${name}"\nHighly Recommended Title: Buy Genuine ${name} Online | AL ZOAL Roasters\nRecommended Meta Desc: Indulge in artisanal luxury of ${name}. High-fidelity, direct trade, and handpicked premium quality beans. Order now in Al Hofuf.`,
    aiTranslationAr: `مزيج فاخر وحصري: يمثل المنتج "${name}" ذروة الجودة الحرفية السعودية المحمصة بعناية فائقة.`,
    aiTranslationEn: `Bespoke Reserve Blend: The "${name}" catalog item represents high-end boutique roasting standards.`,
    aiTags: `specialty, premium, handcrafted, ${category || 'traditional'}`,
    aiAltText: `Premium high-resolution capture showcasing the exquisite detail and luxury packaging of ${name}.`,
    aiSearchOptimization: `${name.toLowerCase().replace(/\s+/g, ', ')}, specialty, traditional coffee, saudi roasters, premium beans, buy online`,
    aiRelatedProducts: `This premium ${name} is best complemented by Al-Hasa Dates, our Single-Origin Yemen Haraz Reserve, and hand-ground cardamom blends.`,
    aiProductRecommendation: `Pairs exceptionally well with traditional dates, organic dark chocolate, and Al-Hasa traditional breads.`
  };

  if (!process.env.GEMINI_API_KEY) {
    console.warn('⚠️ process.env.GEMINI_API_KEY is not set. Using enterprise fallback copy.');
    return res.json(fallbackData);
  }

  try {
    const interaction = await getAiClient().interactions.create({
      model: 'gemini-3.6-flash',
      input: prompt,
      response_format: {
        type: Type.OBJECT,
        properties: {
          aiProductSummary: { type: Type.STRING },
          aiSeoSuggestions: { type: Type.STRING },
          aiTranslationAr: { type: Type.STRING },
          aiTranslationEn: { type: Type.STRING },
          aiTags: { type: Type.STRING },
          aiAltText: { type: Type.STRING },
          aiSearchOptimization: { type: Type.STRING },
          aiRelatedProducts: { type: Type.STRING },
          aiProductRecommendation: { type: Type.STRING },
        },
        required: [
          'aiProductSummary', 'aiSeoSuggestions', 'aiTranslationAr', 
          'aiTranslationEn', 'aiTags', 'aiAltText', 
          'aiSearchOptimization', 'aiRelatedProducts', 'aiProductRecommendation'
        ]
      }
    });

    const text = interaction.output_text;
    if (text) {
      const resultObj = JSON.parse(text);
      return res.json(resultObj);
    } else {
      throw new Error('Gemini returned empty text.');
    }
  } catch (err: any) {
    console.error('❌ Gemini generation failed, returning high-fidelity fallback copy:', err.message || err);
    return res.json(fallbackData);
  }
});

// Post order to trigger automated luxury confirmation emails
app.post('/api/orders/email', async (req, res) => {
  const { order } = req.body;

  if (!order || !order.id || !order.customerName || !order.email) {
    return res.status(400).json({ error: 'Invalid order structure.' });
  }

  const logs = await readEmailDbAsync();

  // "Never send duplicate emails" - check if this order already has a successful or pending email confirmation log
  const duplicate = logs.find((r) => r.orderId === order.id && (r.deliveryStatus === 'sent' || r.deliveryStatus === 'retrying'));
  if (duplicate) {
    return res.status(200).json({
      success: true,
      duplicate: true,
      message: `Email already sent or currently sending for order ${order.id}.`,
      logId: duplicate.id,
      deliveryStatus: duplicate.deliveryStatus,
    });
  }

  // Create new email delivery record
  const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const newLog: EmailLog = {
    id: logId,
    orderId: order.id,
    customerName: order.customerName,
    customerEmail: order.email,
    orderDate: order.date || new Date().toISOString().substring(0, 10),
    totalAmount: order.total || 0,
    deliveryStatus: 'retrying', // marked initially as in-progress / retrying
    attemptsCount: 0,
    lastAttemptAt: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Order registration accepted. Delivery processing initiated.`],
    orderData: order,
  };

  logs.push(newLog);
  await writeEmailDbAsync(logs);

  // Trigger non-blocking email-sending background workers with automated retry
  sendEmailWithRetry(order, logId, 3, 2000).catch((err) => {
    console.error('Unhandled background worker error sending email:', err);
  });

  return res.status(201).json({
    success: true,
    message: 'Email confirmation triggered successfully.',
    logId,
    deliveryStatus: 'initiated',
  });
});

// ==========================================
// SUPABASE INTEGRATION UTILITIES API
// ==========================================

// Get Supabase Connection Status and instructions
app.get('/api/supabase/status', authenticateRequest, requireRole(['admin']), async (req, res) => {
  try {
    const configured = isSupabaseConfigured();
    let connected = false;
    let tableCounts: any = null;
    let errorMessage = '';

    if (configured) {
      // Prefer the service-role client so the probe reflects real database access
      // instead of RLS blocking an anonymous read.
      const supabase = getServiceSupabaseClient() || getSupabaseClient();
      if (supabase) {
        try {
          // Attempt a simple ping select
          const { count, error } = await supabase.from('zoal_users').select('*', { count: 'exact', head: true });
          if (!error) {
            connected = true;
            
            // Get stats for tables
            const { count: sessionCount } = await supabase.from('zoal_sessions').select('*', { count: 'exact', head: true });
            const { count: logsCount } = await supabase.from('zoal_activity_logs').select('*', { count: 'exact', head: true });
            const { count: emailsCount } = await supabase.from('zoal_email_logs').select('*', { count: 'exact', head: true });

            tableCounts = {
              users: count || 0,
              sessions: sessionCount || 0,
              activity_logs: logsCount || 0,
              email_logs: emailsCount || 0
            };
          } else {
            errorMessage = error.message;
            if (error.code === '42P01') {
              errorMessage = 'Required tables do not exist in your Supabase database yet. Please run the provided SQL Schema script in your Supabase SQL Editor.';
            }
          }
        } catch (err: any) {
          errorMessage = err.message || String(err);
        }
      }
    }

    return res.json({
      configured,
      connected,
      errorMessage,
      tableCounts,
      sqlSchema: SUPABASE_SQL_SCHEMA,
      endpoints: {
        status: '/api/supabase/status',
        sync: '/api/supabase/sync'
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// Migration endpoint removed
app.post('/api/supabase/sync', async (req, res) => {
  return res.status(501).json({ error: 'Data synchronization is no longer supported.' });
});

// =========================================================================
//             AL ZOAL LUXURY BOUTIQUE - BRANDING PERSISTENCE API
// =========================================================================
// ENTERPRISE BRANDING & GLOBAL SETTINGS (SAFE PROJECTION & AUDIT LOGGED)
// =========================================================================

/**
 * Maps database row to a strictly safe client-facing settings projection.
 * Under ZERO circumstances will this projection contain raw secrets,
 * database credentials, private keys, or smtp_pass.
 */
const mapBrandingToSafeClientSettings = (row: any) => {
  let socialLinks: any = {};
  if (row.social_links) {
    if (typeof row.social_links === 'string') {
      try {
        socialLinks = JSON.parse(row.social_links);
      } catch (e) {
        socialLinks = {};
      }
    } else if (typeof row.social_links === 'object') {
      socialLinks = row.social_links;
    }
  }

  return {
    businessName: row.business_name || 'AL ZOAL Enterprise',
    businessLogo: resolveBrandingLogo(row.business_logo),
    favicon: resolveBrandingFavicon(row.favicon),
    address: row.address || 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
    email: row.email || 'alzoal3003@gmail.com',
    phone: row.phone || '+966 56 769 9315',
    instagram: socialLinks?.instagram || row.instagram || 'https://instagram.com/alzoal',
    twitter: socialLinks?.twitter || row.twitter || 'https://twitter.com/alzoal',
    website: row.website || 'https://alzoal.sa',
    language: row.language || 'en',
    currency: row.currency || 'SAR',
    shippingFeeDefault: row.shipping_fee_default !== null && row.shipping_fee_default !== undefined ? Number(row.shipping_fee_default) : 35,
    shippingFreeThreshold: row.shipping_free_threshold !== null && row.shipping_free_threshold !== undefined ? Number(row.shipping_free_threshold) : 500,
    taxRate: row.tax_rate !== null && row.tax_rate !== undefined ? Number(row.tax_rate) : 15,
    taxId: row.tax_id || 'VAT-789-ZOAL-99',
    smtpHost: row.smtp_host || 'smtp.zoal-cloud.sa',
    smtpPort: row.smtp_port ? String(row.smtp_port) : '587',
    smtpUser: row.smtp_user || 'relays@zoal.sa',
    ipWhitelist: row.ip_whitelist || '0.0.0.0/0',
    sessionExpirationMinutes: row.session_expiration_minutes !== null && row.session_expiration_minutes !== undefined ? Number(row.session_expiration_minutes) : 120,
    autoBackupFrequency: row.auto_backup_frequency || 'daily',
    accentColor: row.accent_color || '#D4AF37',
    companyDescription: row.company_description || 'Al Zoal Luxury Boutique - Sovereign Enterprise Class Boutique and Media Management Platform',
    theme: row.theme || 'dark'
  };
};

/**
 * Checks for required branding row. 
 * In production, this should exist via migrations.
 * In development, we can ensure a row exists if missing.
 */
async function ensureBrandingRowExists() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return;

  const client = new Client({
    connectionString,
    ssl: pgSslOptions()
  });

  try {
    await client.connect();
    
    // Schema changes are managed only by the reviewed migration runner.
    // Startup must not run tracker or application schema DDL.


    // We only perform safe DML operations here if absolutely necessary for app startup.
    const res = await client.query('SELECT COUNT(*) FROM branding_settings');
    const count = parseInt(res.rows[0].count, 10);
    
    if (count === 0 && process.env.NODE_ENV !== 'production') {
      console.log('🌱 Populating empty branding_settings table with default enterprise settings (Dev Only)...');
      const defaultSocial = JSON.stringify({
        instagram: 'https://instagram.com/alzoal',
        twitter: 'https://twitter.com/alzoal'
      });
      await client.query(`
        INSERT INTO branding_settings (
          id, business_name, business_logo, favicon, company_description, phone, email, website, address, social_links, accent_color, theme, language, currency, shipping_fee_default, shipping_free_threshold, tax_rate, tax_id, smtp_host, smtp_port, smtp_user, smtp_pass, ip_whitelist, session_expiration_minutes, auto_backup_frequency, updated_by
        ) VALUES (
          1, 'AL ZOAL Enterprise', '/images/branding/zoallogo-crest.png', '/images/branding/zoallogo-favicon.png', 'Al Zoal Luxury Boutique - Al Zoal Luxury Boutique - Sovereign Enterprise Class Boutique and Media Management Platform', '+966 56 769 9315', 'alzoal3003@gmail.com', 'https://alzoal.sa', 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia', $1, '#D4AF37', 'dark', 'en', 'SAR', 35, 500, 15, 'VAT-789-ZOAL-99', 'smtp.zoal-cloud.sa', '587', 'relays@zoal.sa', '**********', '0.0.0.0/0', 120, 'daily', 'System'
        )
      `, [defaultSocial]);
    }
  } catch (err: any) {
    console.error('⚠️ branding_settings row check failed (Expected if migrations not run):', err.message);
  } finally {
    try { await client.end(); } catch (e) {}
  }
}

app.get('/api/branding', async (req, res) => {
  // Prefer the configured Supabase API client. This avoids opening a raw pg DNS
  // connection on every branding request and keeps branding available in serverless.
  const defaults = {
    businessName: 'AL ZOAL Enterprise',
    businessLogo: DEFAULT_BRANDING_LOGO,
    favicon: DEFAULT_BRANDING_FAVICON,
    address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
    email: 'alzoal3003@gmail.com',
    phone: '+966 56 769 9315',
    instagram: 'https://instagram.com/alzoal',
    twitter: 'https://twitter.com/alzoal',
    language: 'en',
    currency: 'SAR',
    shippingFeeDefault: 35,
    shippingFreeThreshold: 500,
    taxRate: 15,
    taxId: 'VAT-789-ZOAL-99',
    smtpHost: 'smtp.zoal-cloud.sa',
    smtpPort: '587',
    smtpUser: 'relays@zoal.sa',
    ipWhitelist: '0.0.0.0/0',
    sessionExpirationMinutes: 120,
    autoBackupFrequency: 'daily',
    accentColor: '#D4AF37',
    companyDescription: 'Al Zoal Luxury Boutique - Sovereign Enterprise Class Boutique and Media Management Platform',
    website: 'https://alzoal.sa',
    theme: 'dark'
  };

  // Branding changes rarely, so serve a short cached copy from the shared pool
  // instead of opening a new database connection on every page load.
  try {
    const cachedBranding = await getCachedJson(
      'public:branding',
      30_000,
      5 * 60_000,
      async () => {
        const rows = await queryRead<any>('SELECT * FROM branding_settings WHERE id = 1 LIMIT 1');
        return rows && rows.length > 0 ? mapBrandingToSafeClientSettings(rows[0]) : null;
      }
    );
    if (cachedBranding) {
      return res.json(cachedBranding);
    }
  } catch (dbErr: any) {
    // Fall through to the Supabase / defaults path
  }

  try {
    const supabase = getServiceSupabaseClient();
    if (supabase && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { data, error } = await supabase
        .from('branding_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        return res.json(mapBrandingToSafeClientSettings(data));
      }
    }
  } catch (err: any) {
    // Non-blocking fallback
  }

  return res.json(defaults);
});

app.post('/api/branding', authenticateRequest, requireRole(['manager']), async (req: any, res) => {
  try {
    const config = req.body;
    if (!config) {
      return res.status(400).json({ error: 'Missing configuration body.' });
    }

    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      return res.status(500).json({ error: 'Database is not configured.' });
    }

    // Backend Validation with safe fallbacks
    const businessName = String(config.businessName || 'AL ZOAL Enterprise').trim().slice(0, 255);
    const businessLogo = resolveBrandingLogo(config.businessLogo);
    const favicon = resolveBrandingFavicon(config.favicon);
    const companyDescription = config.companyDescription || 'Al Zoal Luxury Boutique - Sovereign Enterprise Class Boutique and Media Management Platform';
    const phone = config.phone || '+966 56 769 9315';
    const email = config.email || 'alzoal3003@gmail.com';
    const website = config.website || 'https://alzoal.sa';
    const address = config.address || 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia';
    const accentColor = config.accentColor || '#D4AF37';
    const theme = config.theme || 'dark';
    const language = config.language || 'en';
    const currency = config.currency || 'SAR';
    const taxId = config.taxId || 'VAT-789-ZOAL-99';
    const smtpHost = config.smtpHost || 'smtp.zoal-cloud.sa';
    const smtpPort = config.smtpPort ? String(config.smtpPort).slice(0, 10) : '587';
    const smtpUser = config.smtpUser || 'relays@zoal.sa';
    const ipWhitelist = config.ipWhitelist || '0.0.0.0/0';
    const autoBackupFrequency = config.autoBackupFrequency || 'daily';

    const shippingFeeDefault = Number.isFinite(Number(config.shippingFeeDefault)) && Number(config.shippingFeeDefault) >= 0
      ? Number(config.shippingFeeDefault)
      : 35;
    const shippingFreeThreshold = Number.isFinite(Number(config.shippingFreeThreshold)) && Number(config.shippingFreeThreshold) >= 0
      ? Number(config.shippingFreeThreshold)
      : 500;
    const taxRate = Number.isFinite(Number(config.taxRate)) && Number(config.taxRate) >= 0 && Number(config.taxRate) <= 100
      ? Number(config.taxRate)
      : 15;
    const sessionExpirationMinutes = Number.isFinite(Number(config.sessionExpirationMinutes)) && Number(config.sessionExpirationMinutes) >= 5 && Number(config.sessionExpirationMinutes) <= 1440
      ? Number(config.sessionExpirationMinutes)
      : 120;

    // SMTP credentials are server-only. Normal CMS settings updates never accept or rotate smtp_pass.
    // Existing credentials remain untouched during every branding update.

    const socialLinks = JSON.stringify({
      instagram: config.instagram || '',
      twitter: config.twitter || ''
    });

    const client = new Client({
      connectionString,
      ssl: pgSslOptions()
    });

    await client.connect();

    const query = `
      INSERT INTO branding_settings (
        id, business_name, business_logo, favicon, company_description, phone, email, website, address, social_links, accent_color, theme, language, currency, shipping_fee_default, shipping_free_threshold, tax_rate, tax_id, smtp_host, smtp_port, smtp_user, smtp_pass, ip_whitelist, session_expiration_minutes, auto_backup_frequency, updated_by
      ) VALUES (
        1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25
      ) ON CONFLICT (id) DO UPDATE SET
        business_name = EXCLUDED.business_name,
        business_logo = EXCLUDED.business_logo,
        favicon = EXCLUDED.favicon,
        company_description = EXCLUDED.company_description,
        phone = EXCLUDED.phone,
        email = EXCLUDED.email,
        website = EXCLUDED.website,
        address = EXCLUDED.address,
        social_links = EXCLUDED.social_links,
        accent_color = EXCLUDED.accent_color,
        theme = EXCLUDED.theme,
        language = EXCLUDED.language,
        currency = EXCLUDED.currency,
        shipping_fee_default = EXCLUDED.shipping_fee_default,
        shipping_free_threshold = EXCLUDED.shipping_free_threshold,
        tax_rate = EXCLUDED.tax_rate,
        tax_id = EXCLUDED.tax_id,
        smtp_host = EXCLUDED.smtp_host,
        smtp_port = EXCLUDED.smtp_port,
        smtp_user = EXCLUDED.smtp_user,
        smtp_pass = branding_settings.smtp_pass,
        ip_whitelist = EXCLUDED.ip_whitelist,
        session_expiration_minutes = EXCLUDED.session_expiration_minutes,
        auto_backup_frequency = EXCLUDED.auto_backup_frequency,
        updated_at = CURRENT_TIMESTAMP,
        updated_by = EXCLUDED.updated_by
      RETURNING *;
    `;

    const values = [
      businessName,
      businessLogo,
      favicon,
      companyDescription,
      phone,
      email,
      website,
      address,
      socialLinks,
      accentColor,
      theme,
      language,
      currency,
      shippingFeeDefault,
      shippingFreeThreshold,
      taxRate,
      taxId,
      smtpHost,
      smtpPort,
      smtpUser,
      process.env.SMTP_PASS || null,
      ipWhitelist,
      sessionExpirationMinutes,
      autoBackupFrequency,
      req.user?.email || 'Admin'
    ];

    const result = await client.query(query, values);
    await client.end();

    const updatedRow = result.rows[0];

    // Enterprise Audit Logging (without storing sensitive payload)
    try {
      await logActivityAsync(
        req.user?.id || req.user?.userId || null,
        req.user?.email || 'admin@zoal.sa',
        'UPDATED_BRANDING_SETTINGS',
        req.ip || req.connection?.remoteAddress || '127.0.0.1',
        req.headers['user-agent'] || 'Admin Dashboard'
      );
    } catch (auditErr: any) {
      console.warn('⚠️ Non-blocking audit log error:', auditErr.message || auditErr);
    }

    invalidateCachedJson('public:branding');
    return res.json({ success: true, settings: mapBrandingToSafeClientSettings(updatedRow) });
  } catch (err: any) {
    console.error('❌ Error updating branding settings:', err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// =========================================================================
//             AL ZOAL LUXURY BOUTIQUE - STORAGE API ENDPOINTS
// =========================================================================

// Allowed storage buckets for safety
const ALLOWED_STORAGE_BUCKETS = [
  'products',
  'categories',
  'brands',
  'avatars',
  'gallery',
  'banners',
  'blogs',
  'documents',
  'invoices',
  'homepage-editorial'
];

// Single file upload endpoint
app.post('/api/storage/upload', authenticateRequest, requireRole(['staff']), storageUploadMiddleware, async (req, res) => {
  try {
    if (!isSupabaseConfigured()) {
      return res.status(400).json({ error: 'Supabase is not configured.' });
    }

    const { file } = req;
    if (!file) {
      return res.status(400).json({ error: 'No file was uploaded.' });
    }

    const bucket = req.body.bucket || 'products';
    if (!ALLOWED_STORAGE_BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: `Invalid bucket name. Allowed buckets: ${ALLOWED_STORAGE_BUCKETS.join(', ')}` });
    }

    // Use provided custom path/filename, otherwise fallback to timestamped original name
    const timestamp = Date.now();
    const sanitizedOriginalName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const pathInBucket = req.body.path || `${timestamp}_${sanitizedOriginalName}`;

    console.log(`🔄 Uploading file through API proxy to bucket "${bucket}" with path "${pathInBucket}"...`);
    // NOTE: uploadToSupabase internally calls validateFileSecurity for Enterprise protection
    const result = await uploadToSupabase(bucket, pathInBucket, file.buffer, file.mimetype);

    if (!result.success) {
      return res.status(500).json({ error: result.error || 'Failed to upload to Supabase' });
    }

    return res.json({
      success: true,
      url: result.url,
      bucket,
      path: pathInBucket,
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype
    });
  } catch (err: any) {
    console.error('❌ Error in /api/storage/upload:', err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// List files in a bucket endpoint
app.get('/api/storage/list', authenticateRequest, requireRole(['staff']), async (req, res) => {
  try {
    if (!isSupabaseConfigured()) {
      return res.status(400).json({ error: 'Supabase is not configured.' });
    }

    const bucket = req.query.bucket ? String(req.query.bucket) : 'products';
    if (!ALLOWED_STORAGE_BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: `Invalid bucket name. Allowed: ${ALLOWED_STORAGE_BUCKETS.join(', ')}` });
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return res.status(500).json({ error: 'Failed to initialize Supabase client.' });
    }

    console.log(`🔄 Fetching list of files from bucket "${bucket}"...`);
    const { data: files, error } = await supabase.storage.from(bucket).list('', {
      limit: 100,
      sortBy: { column: 'created_at', order: 'desc' }
    });

    if (error) {
      console.error(`❌ Supabase Storage list error [Bucket: ${bucket}]:`, error.message);
      return res.status(500).json({ error: error.message });
    }

    // Map files to include standard public URLs and optimized image URLs
    const mappedFiles = files.map(file => {
      let url = '';
      let optimizedUrl = '';

      if (bucket !== 'invoices') {
        const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(file.name);
        url = urlData?.publicUrl || '';
        optimizedUrl = getOptimizedImageUrl(bucket, file.name, { width: 300, quality: 80 });
      } else {
        url = `/api/storage/private/${bucket}/${file.name}`;
        optimizedUrl = url; // No optimization for private invoices (PDFs)
      }

      return {
        name: file.name,
        id: file.id,
        size: file.metadata?.size || 0,
        mimeType: file.metadata?.mimetype || 'application/octet-stream',
        createdAt: file.created_at,
        url,
        optimizedUrl
      };
    });

    return res.json({
      success: true,
      bucket,
      files: mappedFiles
    });
  } catch (err: any) {
    console.error('❌ Error in /api/storage/list:', err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// Delete file endpoint
app.post('/api/storage/delete', authenticateRequest, requireRole(['staff']), async (req, res) => {
  try {
    if (!isSupabaseConfigured()) {
      return res.status(400).json({ error: 'Supabase is not configured.' });
    }

    const { bucket, path: filePath } = req.body;
    if (!bucket || !filePath) {
      return res.status(400).json({ error: 'Parameters "bucket" and "path" are required.' });
    }

    if (!ALLOWED_STORAGE_BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: `Invalid bucket name. Allowed: ${ALLOWED_STORAGE_BUCKETS.join(', ')}` });
    }

    console.log(`🔄 Deleting file from bucket "${bucket}" at path "${filePath}"...`);
    const result = await deleteFromSupabase(bucket, filePath);

    if (!result.success) {
      return res.status(500).json({ error: result.error || 'Failed to delete from Supabase' });
    }

    return res.json({ success: true, message: 'File deleted successfully.' });
  } catch (err: any) {
    console.error('❌ Error in /api/storage/delete:', err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// Image optimization URL generation proxy / utility
app.get('/api/storage/optimize', (req, res) => {
  const { bucket, path: filePath, width, height, quality, resize } = req.query;
  
  if (!bucket || !filePath) {
    return res.status(400).json({ error: 'Parameters "bucket" and "path" are required.' });
  }

  const optUrl = getOptimizedImageUrl(
    String(bucket),
    String(filePath),
    {
      width: width ? parseInt(String(width)) : undefined,
      height: height ? parseInt(String(height)) : undefined,
      quality: quality ? parseInt(String(quality)) : undefined,
      resize: resize as 'cover' | 'contain' | 'fill' | undefined
    }
  );

  return res.json({ optimizedUrl: optUrl });
});

// Secure Proxy for private invoice downloads
app.get('/api/storage/private/invoices/:path(*)', async (req, res) => {
  try {
    if (!isSupabaseConfigured()) {
      return res.status(400).json({ error: 'Supabase is not configured.' });
    }

    const filePath = req.params.path;
    if (!filePath) {
      return res.status(400).json({ error: 'Invoice path is required.' });
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return res.status(500).json({ error: 'Failed to initialize Supabase client.' });
    }

    console.log(`🔒 Authenticated backend downloading private invoice: "${filePath}"...`);
    const { data, error } = await supabase.storage.from('invoices').download(filePath);

    if (error) {
      console.error(`❌ Invoice retrieval failed:`, error.message);
      return res.status(404).json({ error: `Invoice file not found: ${error.message}` });
    }

    const buffer = Buffer.from(await data.arrayBuffer());
    res.setHeader('Content-Type', data.type || 'application/pdf');
    // Content-Disposition forces standard browser visualization/download
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(filePath)}"`);
    return res.send(buffer);
  } catch (err: any) {
    console.error('❌ Error in proxying private invoice:', err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// Helper to generate the luxury HTML inquiry email template
function generateInquiryEmailHtml(inquiry: { id: string; name: string; email: string; phone: string; message: string; date: string; meta?: any }): string {
  const securityLog = inquiry.meta ? `
    <tr>
      <td colspan="2" style="border-top: 1px solid #1a1a1a; padding-top: 15px; font-size: 11px; color: #8F6F27; text-transform: uppercase; letter-spacing: 0.1em; font-family: monospace; font-weight: bold; padding-bottom: 8px;">
        Security Audit Log:
      </td>
    </tr>
    <tr>
      <td colspan="2" style="font-size: 10px; color: #666666; font-family: monospace; background-color: #050505; border: 1px solid #151515; padding: 10px; border-radius: 2px;">
        IP: ${inquiry.meta.ip || 'Unknown'}<br/>
        UA: ${inquiry.meta.userAgent || 'Unknown'}<br/>
        AUTH: VERIFIED_SUBMISSION
      </td>
    </tr>
  ` : '';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New AL ZOAL Privy Inquiry Received</title>
  <style>
    body {
      background-color: #000000;
      color: #ffffff;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      -webkit-text-size-adjust: none;
      -ms-text-size-adjust: none;
    }
    @media only screen and (max-width: 600px) {
      .container {
        width: 100% !important;
        padding: 15px !important;
      }
    }
  </style>
</head>
<body style="background-color: #000000; color: #ffffff; padding: 20px 0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #000000; width: 100%;">
    <tr>
      <td align="center">
        <!-- Main Wrapper (600px max) -->
        <table class="container" width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #050505; border: 1px solid #1c180e; border-radius: 4px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.9);">
          
          <!-- Double Gold Border Header Spacer -->
          <tr>
            <td height="4" style="background: linear-gradient(90deg, #8F6F27 0%, #E2C573 50%, #8F6F27 100%);"></td>
          </tr>

          <!-- Corporate Brand Banner -->
          <tr>
            <td align="center" style="padding: 40px 40px 25px 40px; border-bottom: 1px solid #111111;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="text-align: center;">
                <tr>
                  <td>
                    <!-- Elegant Serif Logo Text -->
                    <div style="font-family: 'Times New Roman', Times, 'Playfair Display', Georgia, serif; font-size: 32px; font-weight: bold; color: #D4AF37; letter-spacing: 0.35em; text-transform: uppercase; margin-bottom: 5px;">
                      ZOAL
                    </div>
                    <div style="font-size: 9px; font-weight: 500; color: #8F6F27; letter-spacing: 0.55em; text-transform: uppercase;">
                      Curated Excellence
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Confirmation Announcement Message -->
          <tr>
            <td style="padding: 40px 40px 20px 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding-bottom: 20px;">
                    <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; border-radius: 50%; background-color: rgba(212, 175, 55, 0.1); border: 1px solid rgba(212, 175, 55, 0.3); text-align: center; color: #D4AF37; font-size: 20px; font-weight: bold;">
                      ✉
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-bottom: 30px;">
                    <h2 style="font-size: 18px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.15em; margin: 0; font-family: 'Times New Roman', Times, serif;">
                      New Privy Inquiry Registered
                    </h2>
                    <p style="font-size: 11px; color: #D4AF37; text-transform: uppercase; letter-spacing: 0.1em; margin: 8px 0 0 0; font-family: monospace;">
                      Reference ID: ${inquiry.id}
                    </p>
                  </td>
                </tr>
                
                <!-- Inquiry Details Card -->
                <tr>
                  <td style="padding: 25px; background-color: #0b0b0b; border: 1px solid #1a1a1a; border-radius: 2px;">
                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding-bottom: 12px; font-size: 11px; color: #8F6F27; text-transform: uppercase; letter-spacing: 0.1em; font-family: monospace; font-weight: bold; width: 120px;">
                          Name:
                        </td>
                        <td style="padding-bottom: 12px; font-size: 13px; color: #ffffff; font-weight: 600;">
                          ${inquiry.name}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-bottom: 12px; font-size: 11px; color: #8F6F27; text-transform: uppercase; letter-spacing: 0.1em; font-family: monospace; font-weight: bold;">
                          Email Address:
                        </td>
                        <td style="padding-bottom: 12px; font-size: 13px; color: #ffffff; font-family: monospace;">
                          <a href="mailto:${inquiry.email}" style="color: #D4AF37; text-decoration: none;">${inquiry.email}</a>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-bottom: 12px; font-size: 11px; color: #8F6F27; text-transform: uppercase; letter-spacing: 0.1em; font-family: monospace; font-weight: bold;">
                          Phone Axis:
                        </td>
                        <td style="padding-bottom: 12px; font-size: 13px; color: #ffffff; font-family: monospace;">
                          <a href="tel:${inquiry.phone}" style="color: #D4AF37; text-decoration: none;">${inquiry.phone}</a>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-bottom: 12px; font-size: 11px; color: #8F6F27; text-transform: uppercase; letter-spacing: 0.1em; font-family: monospace; font-weight: bold;">
                          Registered At:
                        </td>
                        <td style="padding-bottom: 12px; font-size: 13px; color: #ffffff; font-family: monospace;">
                          ${inquiry.date}
                        </td>
                      </tr>
                      <tr>
                        <td colspan="2" style="border-top: 1px solid #1a1a1a; padding-top: 15px; font-size: 11px; color: #8F6F27; text-transform: uppercase; letter-spacing: 0.1em; font-family: monospace; font-weight: bold; padding-bottom: 8px;">
                          Inquiry Narrative:
                        </td>
                      </tr>
                      <tr>
                        <td colspan="2" style="font-size: 13px; color: #e4e4e7; line-height: 1.6; white-space: pre-wrap; background-color: #050505; border: 1px solid #151515; padding: 15px; border-radius: 2px;">
                          ${inquiry.message}
                        </td>
                      </tr>
                      ${securityLog}
                    </table>
                  </td>
                </tr>

                <tr>
                  <td align="center" style="padding-top: 35px; padding-bottom: 15px;">
                    <p style="font-size: 11px; color: #a1a1aa; line-height: 1.6; max-width: 320px; text-align: center; margin: 0;">
                      Please log in to your staff or admin dashboard to review the submission or coordinate response protocols.
                    </p>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <!-- Footer Area -->
          <tr>
            <td style="background-color: #020202; border-top: 1px solid #111111; padding: 40px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="font-size: 10px; color: #52525b; line-height: 1.5; font-family: monospace; text-transform: uppercase; letter-spacing: 0.05em;">
                    © 2026 ZOAL Group. Curated Luxury Coffee, Fashion & Homeware. All Rights Reserved.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// POST Contact Inquiry endpoint
app.post('/api/contact', validateContactSecurity, async (req: any, res) => {
  try {
    const { name, email, phone, message, msg } = req.body;
    const finalMessage = message || msg;
    const meta = req.securityMetadata || {};

    // 1. Validate Input
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a valid name (at least 2 characters).' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== 'string' || !emailRegex.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!phone || typeof phone !== 'string' || phone.trim().length < 5) {
      return res.status(400).json({ error: 'Please enter a valid phone number.' });
    }

    if (!finalMessage || typeof finalMessage !== 'string' || finalMessage.trim().length < 5) {
      return res.status(400).json({ error: 'Please describe your inquiry in more detail (at least 5 characters).' });
    }

    const inquiryId = `INQ-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();

    // 2. Save Inquiry to Supabase (zoal_inquiries table)
    let supabaseSaved = false;
    const supabase = getSupabaseClient();
    
    if (supabase) {
      try {
        const { error } = await supabase.from('zoal_inquiries').insert([
          {
            id: inquiryId,
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            message: finalMessage.trim(),
            created_at: nowIso
          }
        ]);

        if (error) {
          console.error('⚠️ Supabase zoal_inquiries insertion error:', error.message);
          // Try inserting to alternative contact_messages if required
          const { error: fallbackError } = await supabase.from('contact_messages').insert([
            {
              id: inquiryId,
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim(),
              message: finalMessage.trim(),
              created_at: nowIso
            }
          ]);
          if (fallbackError) {
            console.error('⚠️ Supabase fallback contact_messages insertion error:', fallbackError.message);
          } else {
            supabaseSaved = true;
            console.log('✅ Inquiry saved to contact_messages fallback table.');
          }
        } else {
          supabaseSaved = true;
          console.log(`✅ Inquiry ${inquiryId} saved successfully (IP: ${meta.ip}).`);
        }
      } catch (dbErr: any) {
        console.error('❌ Exception writing to Supabase:', dbErr.message || dbErr);
      }
    } else {
      console.warn('⚠️ Supabase is not configured. Saving database record skipped.');
    }

    // 3. Send HTML email notification via Nodemailer
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = parseInt(process.env.SMTP_PORT || '465');
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const smtpFrom = process.env.SMTP_FROM || 'orders@zoalgroup.com';

    let emailSent = false;
    let emailWarning = '';

    if (!smtpHost || !smtpUser || !smtpPass) {
      emailWarning = 'SMTP variables are not fully configured. Email notification could not be dispatched.';
      console.warn(`⚠️ ${emailWarning}`);
    } else {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

        const formattedDate = new Date().toLocaleString('en-US', { timeZone: 'UTC' }) + ' UTC';
        const emailHtml = generateInquiryEmailHtml({
          id: inquiryId,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          message: finalMessage.trim(),
          date: formattedDate,
          meta
        });

        await transporter.sendMail({
          from: `"AL ZOAL Luxury Inquiry" <${smtpFrom}>`,
          to: smtpFrom, // Admin / Support team email recipient
          replyTo: email.trim(), // Replying goes directly to the inquirer
          subject: `✉ [New Privy Inquiry] ${name.trim()} - Ref: ${inquiryId}`,
          html: emailHtml,
        });

        emailSent = true;
        console.log(`✉ Contact inquiry notification email sent to ${smtpFrom} (Reply-to: ${email}).`);
      } catch (mailErr: any) {
        console.error('❌ Nodemailer failed to send contact notification email:', mailErr.message || mailErr);
        emailWarning = `Failed to dispatch email notification: ${mailErr.message || mailErr}`;
      }
    }

    // 4. Return response
    return res.status(supabaseSaved ? 200 : 503).json({
      success: supabaseSaved,
      id: inquiryId,
      inquiryId,
      message: supabaseSaved ? 'Your inquiry has been processed successfully.' : 'We could not securely store your inquiry. Please try again.',
      supabaseSaved,
      emailSent,
      warning: emailWarning || undefined
    });

  } catch (err: any) {
    console.error('Error in /api/contact handler:', err);
    return res.status(500).json({ error: err.message || 'An unexpected error occurred while processing your inquiry.' });
  }
});

// -------------------------------------------------------------
// SUPPORT CENTER API ROUTES
// -------------------------------------------------------------

app.use('/api/support', authenticateRequest);

// --- BLOG PUBLIC API ---
app.get('/api/blog', getBlogPosts);
app.get('/api/blog/posts', getBlogPosts);
app.get('/api/blog/posts/:id', getBlogPostById);
app.post('/api/blog/posts/:id/view', trackBlogPostView);
app.get('/api/blog/preview/:id', authenticateRequest, getBlogPostPreview);
app.get('/api/blog/categories', getCategories);
app.get('/api/blog/tags', getTags);
app.get('/api/blog/authors', getAuthors);
app.get('/api/blog/comments', getComments);
app.post('/api/blog/comments', authenticateRequest, createComment);
app.put('/api/blog/comments/:id', authenticateRequest, updateCommentStatus);
app.delete('/api/blog/comments/:id', authenticateRequest, deleteComment);
app.get('/api/blog/search', searchBlog);
app.get('/api/blog/rss', generateBlogRss);
app.get('/api/blog/sitemap', generateBlogSitemap);
app.post('/api/blog/newsletter', subscribeNewsletter);
app.post('/api/blog/newsletter/subscribe', subscribeNewsletter);

// --- BLOG SCHEDULING API ---
app.post('/api/blog/schedule', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), scheduleBlogPost);
app.post('/api/blog/schedule/cancel', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), cancelPostSchedule);
app.get('/api/blog/schedule', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), getSchedules);

// --- BLOG SEO & METADATA API ---
app.get('/api/blog/seo/:id', getSeo);
app.post('/api/blog/seo', authenticateRequest, requireRole(['admin', 'staff', 'editor']), upsertSeo);

// --- BLOG REVISIONS API ---
app.get('/api/blog/revisions/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), getRevisions);
app.post('/api/blog/revisions', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), createRevision);

// --- BLOG MEDIA API ---
app.get('/api/blog/media', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), getMedia);
app.post('/api/blog/media', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), uploadMedia);
app.put('/api/blog/media/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), updateMedia);
app.delete('/api/blog/media/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), deleteMedia);

// --- BLOG ADMIN API ---
app.post('/api/blog', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), createBlogPost);
app.post('/api/blog/posts', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), createBlogPost);
app.put('/api/blog/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), updateBlogPost);
app.put('/api/blog/posts/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor', 'author']), updateBlogPost);
app.delete('/api/blog/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor']), deleteBlogPost);
app.delete('/api/blog/posts/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor']), deleteBlogPost);

// --- BLOG CATEGORY MANAGEMENT API ---
app.post('/api/blog/categories', authenticateRequest, requireRole(['admin', 'staff', 'editor']), createCategory);
app.put('/api/blog/categories/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor']), updateCategory);
app.delete('/api/blog/categories/:id', authenticateRequest, requireRole(['admin', 'staff', 'editor']), deleteCategory);

app.post('/api/blog/ai-translate', authenticateRequest, requireRole(['admin', 'staff']), async (req, res) => {
  const { sourceLang, targetLang, title, subtitle, excerpt, content } = req.body;
  if (!title) {
    return res.status(400).json({ error: 'Title is required for translation.' });
  }

  const prompt = `You are an elite bilingual luxury copywriter and translator for AL ZOAL, a high-end luxury brand in Saudi Arabia specializing in heritage, fashion, artisan coffee, and gourmet experiences.
Your job is to translate the following blog post details from ${sourceLang === 'en' ? 'English to Arabic' : 'Arabic to English'}.

Source Article Fields:
- Title: ${title || ''}
- Subtitle: ${subtitle || ''}
- Excerpt: ${excerpt || ''}
- Content (Markdown/HTML):
${content || ''}

Translation Instructions:
1. Translate all fields accurately, preserving the prestigious, sophisticated luxury brand voice of AL ZOAL.
2. IMPORTANT: Maintain all Markdown markup formatting, headings (#, ##, ###), bold text (**), bullet points, and link syntax ([text](url)) exactly as they are in the source content.
3. For Arabic translation, write in a highly elegant, eloquent Modern Standard Arabic (Fusha) suitable for a royal or prestigious audience.
4. For English translation, write in an elegant, articulate, high-fashion editorial tone.

Generate the translated fields in the requested JSON structure:
1. translatedTitle
2. translatedSubtitle
3. translatedExcerpt
4. translatedContent`;

  const fallbackData = {
    translatedTitle: sourceLang === 'en' ? `ترجمة: ${title}` : `Translation: ${title}`,
    translatedSubtitle: subtitle ? (sourceLang === 'en' ? `ترجمة: ${subtitle}` : `Translation: ${subtitle}`) : '',
    translatedExcerpt: excerpt ? (sourceLang === 'en' ? `ترجمة: ${excerpt}` : `Translation: ${excerpt}`) : '',
    translatedContent: content ? (sourceLang === 'en' ? `${content}\n\n*(تمت الترجمة آلياً)*` : `${content}\n\n*(Auto-translated)*`) : ''
  };

  if (!process.env.GEMINI_API_KEY) {
    console.warn('⚠️ process.env.GEMINI_API_KEY is not set. Using blog translation fallback.');
    return res.json(fallbackData);
  }

  try {
    const interaction = await getAiClient().interactions.create({
      model: 'gemini-3.6-flash',
      input: prompt,
      response_format: {
        type: Type.OBJECT,
        properties: {
          translatedTitle: { type: Type.STRING },
          translatedSubtitle: { type: Type.STRING },
          translatedExcerpt: { type: Type.STRING },
          translatedContent: { type: Type.STRING },
        },
        required: ['translatedTitle', 'translatedSubtitle', 'translatedExcerpt', 'translatedContent']
      }
    });

    const text = interaction.output_text;
    if (text) {
      const resultObj = JSON.parse(text);
      return res.json(resultObj);
    } else {
      throw new Error('Gemini returned empty text for blog translation.');
    }
  } catch (err: any) {
    console.error('❌ Blog Gemini translation failed, returning fallback:', err.message || err);
    return res.json(fallbackData);
  }
});

// Product reviews: storefront listings and the customer "Product Reviews" tab.
const REVIEW_ROLES = new Set(['customer', 'staff', 'admin', 'manager', 'owner']);

function getReviewsClient() {
  return getServiceSupabaseClient() || getSupabaseClient();
}

async function mapReviewProductIds(supabase: any, rows: any[]) {
  const productUuids = Array.from(new Set(rows.map((row) => row?.product_id).filter(Boolean))) as string[];
  if (productUuids.length === 0) return rows;
  try {
    const { data: productRows } = await supabase
      .from('zoal_supabase_products')
      .select('id, friendly_id')
      .in('id', productUuids);
    const friendlyIdByUuid = new Map((productRows || []).map((row: any) => [String(row.id), String(row.friendly_id || row.id)]));
    return rows.map((row) => ({
      ...row,
      product_id: friendlyIdByUuid.get(String(row.product_id)) || row.product_id
    }));
  } catch {
    return rows;
  }
}

async function hasCompletedPurchase(supabase: any, userId: string, productUuid: string) {
  const { data: orders, error: orderError } = await supabase
    .from('zoal_orders')
    .select('id')
    .eq('customer_id', String(userId))
    .in('status', ['delivered', 'completed', 'Delivered', 'Completed']);
  if (orderError) throw orderError;
  const orderIds = (orders || []).map((order: any) => order.id);
  if (orderIds.length === 0) return false;

  const { data: purchasedItem, error: itemError } = await supabase
    .from('zoal_order_items')
    .select('id')
    .eq('product_id', productUuid)
    .in('order_id', orderIds)
    .limit(1)
    .maybeSingle();
  if (itemError) throw itemError;
  return Boolean(purchasedItem);
}

app.get('/api/reviews', optionalAuthenticate, async (req: any, res: any) => {
  const supabase = getReviewsClient();
  if (!supabase) return res.status(503).json({ success: false, error: 'Reviews database is unavailable.' });

  const mine = String(req.query?.mine || '').toLowerCase() === 'true';
  const limitRaw = Number(req.query?.limit || 10);
  const pageRaw = Number(req.query?.page || 1);
  const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 10, 1), 100);
  const page = Math.max(Number.isFinite(pageRaw) ? Math.floor(pageRaw) : 1, 1);
  const offset = (page - 1) * limit;

  try {
    let query = supabase
      .from('zoal_reviews')
      .select('*', { count: 'exact' });

    if (mine) {
      if (!req.user) {
        return res.status(401).json({ success: false, error: 'Authentication token is required' });
      }
      if (!REVIEW_ROLES.has(String(req.user.role || '').toLowerCase())) {
        return res.status(403).json({ success: false, error: 'Forbidden: Insufficient privileges for this operation' });
      }
      query = query.eq('user_id', String(req.user.id));
    } else {
      const productId = req.query?.productId || req.query?.product_id;
      if (productId) {
        try {
          query = query.eq('product_id', friendlyToUUID(String(productId)));
        } catch {
          return res.status(400).json({ success: false, error: 'Invalid product id.' });
        }
      }
      query = query.eq('is_approved', true);
    }

    const { data: reviews, error, count } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;

    const mappedReviews = await mapReviewProductIds(supabase, reviews || []);
    return res.json({
      success: true,
      data: {
        reviews: mappedReviews,
        pagination: {
          page,
          limit,
          totalItems: count || 0,
          totalPages: Math.ceil((count || 0) / limit),
        }
      }
    });
  } catch (err: any) {
    console.error('GET /api/reviews failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to load reviews.' });
  }
});

app.post('/api/reviews', authenticateRequest, async (req: any, res: any) => {
  const supabase = getReviewsClient();
  if (!supabase) return res.status(503).json({ success: false, error: 'Reviews database is unavailable.' });

  const { product_id, rating: ratingRaw, comment: commentRaw } = req.body || {};
  if (!product_id) return res.status(400).json({ success: false, error: "Missing required field: 'product_id'" });
  const rating = parseInt(String(ratingRaw), 10);
  if (isNaN(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, error: 'Rating must be an integer between 1 and 5 stars' });
  }
  const comment = typeof commentRaw === 'string' ? commentRaw.trim() : '';
  if (!comment) return res.status(400).json({ success: false, error: "Missing required field: 'comment'" });
  if (comment.length > 4000) return res.status(400).json({ success: false, error: 'Review comment is too long.' });

  try {
    if (!REVIEW_ROLES.has(String(req.user?.role || '').toLowerCase())) {
      return res.status(403).json({ success: false, error: 'Forbidden: Insufficient privileges for this operation' });
    }

    let productUuid: string;
    try {
      productUuid = friendlyToUUID(String(product_id));
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid product id.' });
    }

    const { data: product, error: productError } = await supabase
      .from('zoal_products')
      .select('id')
      .eq('id', productUuid)
      .maybeSingle();
    if (productError) throw productError;
    if (!product) return res.status(404).json({ success: false, error: 'Product not found.' });

    if (String(req.user.role || '').toLowerCase() === 'customer') {
      const eligible = await hasCompletedPurchase(supabase, req.user.id, productUuid);
      if (!eligible) {
        return res.status(403).json({ success: false, error: 'Reviews are available only for products from completed purchases.' });
      }
      const { data: existingReview, error: existingError } = await supabase
        .from('zoal_reviews')
        .select('id')
        .eq('user_id', String(req.user.id))
        .eq('product_id', productUuid)
        .limit(1)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existingReview) {
        return res.status(409).json({ success: false, error: 'You already have a review for this product.' });
      }
    }

    const { data: review, error } = await supabase
      .from('zoal_reviews')
      .insert({
        user_id: String(req.user.id),
        product_id: productUuid,
        rating,
        comment,
        // New customer reviews stay pending until a moderator approves them.
        is_approved: false
      })
      .select()
      .single();
    if (error) throw error;

    return res.status(201).json({
      success: true,
      data: { ...review, product_id: String(product_id) }
    });
  } catch (err: any) {
    console.error('POST /api/reviews failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to save review.' });
  }
});

app.put('/api/reviews', authenticateRequest, async (req: any, res: any) => {
  const supabase = getReviewsClient();
  if (!supabase) return res.status(503).json({ success: false, error: 'Reviews database is unavailable.' });

  const { review_id, product_id, rating: ratingRaw, comment: commentRaw } = req.body || {};
  if (!review_id || !product_id) return res.status(400).json({ success: false, error: 'Missing required fields.' });
  const rating = parseInt(String(ratingRaw), 10);
  if (isNaN(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, error: 'Rating must be an integer between 1 and 5 stars' });
  }
  const comment = typeof commentRaw === 'string' ? commentRaw.trim() : '';
  if (!comment) return res.status(400).json({ success: false, error: "Missing required field: 'comment'" });
  if (comment.length > 4000) return res.status(400).json({ success: false, error: 'Review comment is too long.' });

  try {
    if (!REVIEW_ROLES.has(String(req.user?.role || '').toLowerCase())) {
      return res.status(403).json({ success: false, error: 'Forbidden: Insufficient privileges for this operation' });
    }

    let productUuid: string;
    try {
      productUuid = friendlyToUUID(String(product_id));
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid product id.' });
    }

    if (String(req.user.role || '').toLowerCase() === 'customer') {
      const eligible = await hasCompletedPurchase(supabase, req.user.id, productUuid);
      if (!eligible) {
        return res.status(403).json({ success: false, error: 'Reviews are available only for products from completed purchases.' });
      }
    }

    const { data: review, error } = await supabase
      .from('zoal_reviews')
      .update({ product_id: productUuid, rating, comment, is_approved: false })
      .eq('id', String(review_id))
      .eq('user_id', String(req.user.id))
      .select()
      .maybeSingle();
    if (error) throw error;
    if (!review) return res.status(404).json({ success: false, error: 'Review not found.' });

    return res.json({ success: true, data: { ...review, product_id: String(product_id) } });
  } catch (err: any) {
    console.error('PUT /api/reviews failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to update review.' });
  }
});

app.delete('/api/reviews', authenticateRequest, async (req: any, res: any) => {
  const supabase = getReviewsClient();
  if (!supabase) return res.status(503).json({ success: false, error: 'Reviews database is unavailable.' });

  const reviewId = req.query?.review_id || req.query?.reviewId || req.body?.review_id || req.body?.reviewId;
  if (!reviewId) return res.status(400).json({ success: false, error: "Missing required field: 'review_id'" });

  try {
    const { data, error } = await supabase
      .from('zoal_reviews')
      .delete()
      .eq('id', String(reviewId))
      .eq('user_id', String(req.user.id))
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ success: false, error: 'Review not found.' });
    return res.json({ success: true, data: { deleted: true, reviewId: String(reviewId) } });
  } catch (err: any) {
    console.error('DELETE /api/reviews failed:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to delete review.' });
  }
});

// Wishlist: the storefront and the customer directory both read it.
app.get('/api/wishlist', authenticateRequest, async (req: any, res: any) => {
  const supabase = getSupabaseClient();
  if (!supabase) return res.json({ success: true, data: [] });
  try {
    const { data, error } = await supabase.from('zoal_wishlist').select('*').eq('user_id', req.user.id);
    if (error) throw error;
    const rows = data || [];
    const productUuids = rows.map((row: any) => row.product_id).filter(Boolean);
    let friendlyIdByUuid = new Map<string, string>();
    if (productUuids.length > 0) {
      const { data: productRows } = await supabase
        .from('zoal_supabase_products')
        .select('id, friendly_id')
        .in('id', productUuids);
      friendlyIdByUuid = new Map((productRows || []).map((row: any) => [String(row.id), String(row.friendly_id || row.id)]));
    }
    return res.json({
      success: true,
      data: rows.map((row: any) => ({
        ...row,
        product_id: friendlyIdByUuid.get(String(row.product_id)) || row.product_id
      }))
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve wishlist.' });
  }
});

app.post('/api/wishlist', authenticateRequest, async (req: any, res: any) => {
  const { product_id } = req.body || {};
  if (!product_id || typeof product_id !== 'string') return res.status(400).json({ error: 'product_id is required.' });
  const supabase = getSupabaseClient();
  if (!supabase) return res.json({ success: true });
  try {
    // Wishlist rows reference the canonical product UUID, while storefront IDs are friendly IDs.
    const productUuid = friendlyToUUID(product_id);
    const { data: existing, error: readError } = await supabase
      .from('zoal_wishlist')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('product_id', productUuid)
      .maybeSingle();
    if (readError) throw readError;

    if (existing) {
      const { error: deleteError } = await supabase
        .from('zoal_wishlist')
        .delete()
        .eq('user_id', req.user.id)
        .eq('product_id', productUuid);
      if (deleteError) throw deleteError;
      return res.json({ success: true, data: { toggled: 'removed', product_id } });
    }

    const { data, error } = await supabase
      .from('zoal_wishlist')
      .insert({ user_id: req.user.id, product_id: productUuid })
      .select();
    if (error) throw error;
    return res.json({ success: true, data: { toggled: 'added', ...(data?.[0] || {}), product_id } });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update wishlist.' });
  }
});

app.delete('/api/wishlist/:productId', authenticateRequest, async (req: any, res: any) => {
  const supabase = getSupabaseClient();
  if (!supabase) return res.json({ success: true });
  try {
    const { error } = await supabase
      .from('zoal_wishlist')
      .delete()
      .eq('user_id', req.user.id)
      .eq('product_id', friendlyToUUID(req.params.productId));
    if (error) throw error;
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to remove from wishlist.' });
  }
});

// Executive insights feed used by the regional and strategy panels.
app.post('/api/executive/insights', authenticateRequest, requireRole(['owner', 'admin']), executiveModule.getExecutiveInsights);

// Shipping rules and delivery options (Shipping tab and checkout)
app.use('/api/shipping', shippingRoutes);

// Checkout quote: resolves live catalog prices, shipping, coupons and the active
// server-side tax rate. Checkout.tsx calls this before showing authoritative totals.
app.post('/api/checkout', authenticateRequest, requireRole(['customer', 'staff', 'manager', 'admin', 'owner']), async (req: any, res: any) => {
  try {
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) return res.status(400).json({ error: 'Order items must not be empty.' });
    if (items.length > 100) return res.status(400).json({ error: 'Too many order items.' });

    const db = getServiceSupabaseClient() || getSupabaseClient();
    if (!db) return res.status(503).json({ error: 'Checkout service is temporarily unavailable.' });

    let subtotal = 0;
    for (const item of items) {
      const productId = String(item?.product_id || item?.productId || item?.id || '').trim();
      const qty = Number(item?.quantity);
      if (!productId) return res.status(400).json({ error: 'Missing product id.' });
      if (!Number.isInteger(qty) || qty < 1 || qty > 1000) {
        return res.status(400).json({ error: `Invalid quantity for ${productId}.` });
      }
      let uuid = productId;
      try { uuid = friendlyToUUID(productId); } catch {}

      let row: any = null;
      const primary = await db
        .from('zoal_supabase_products')
        .select('id, friendly_id, is_active, price, data')
        .eq('id', uuid)
        .maybeSingle();
      if (!primary.error && primary.data) {
        row = primary.data;
        if (!isProductRowPublic(row)) return res.status(400).json({ error: `Product unavailable: ${productId}` });
        const data = row.data && typeof row.data === 'object' ? row.data : {};
        const price = Number(data.salePrice) > 0 ? Number(data.salePrice) : Number(data.price ?? row.price);
        if (!Number.isFinite(price) || price <= 0) return res.status(400).json({ error: `Product price unavailable: ${productId}` });
        subtotal += price * qty;
        continue;
      }

      const legacy = await db
        .from('zoal_products')
        .select('id, price, sale_price, is_active, metadata')
        .eq('id', uuid)
        .maybeSingle();
      if (!legacy.error && legacy.data && legacy.data.is_active !== false) {
        const price = Number(legacy.data.sale_price ?? legacy.data.price);
        if (!Number.isFinite(price) || price <= 0) return res.status(400).json({ error: `Product price unavailable: ${productId}` });
        subtotal += price * qty;
        continue;
      }
      return res.status(400).json({ error: `Product not found: ${productId}` });
    }

    // Resolve the selected shipping rule on the server. The rules table is optional.
    let shippingCost = 0;
    const shippingMethodId = typeof body.shippingMethodId === 'string' ? body.shippingMethodId.trim() : '';
    if (!shippingMethodId) {
      shippingCost = subtotal >= 500 ? 0 : 35;
    } else if (shippingMethodId === 'free') {
      shippingCost = 0;
    } else {
      let matchedRule: any = null;
      try {
        const { data: ruleRow } = await db
          .from('zoal_shipping_rules')
          .select('shipping_fee, free_shipping_threshold, active')
          .eq('id', shippingMethodId)
          .maybeSingle();
        if (ruleRow && ruleRow.active !== false) matchedRule = ruleRow;
      } catch {}
      if (!matchedRule) matchedRule = DEFAULT_SHIPPING_RULES.find((rule) => rule.id === shippingMethodId) || null;
      if (!matchedRule) return res.status(400).json({ error: 'Selected shipping method is unavailable.' });
      const threshold = matchedRule.free_shipping_threshold ?? 500;
      const fee = subtotal >= threshold ? 0 : Number(matchedRule.shipping_fee);
      if (!Number.isFinite(fee) || fee < 0) return res.status(500).json({ error: 'Invalid shipping configuration.' });
      shippingCost = fee;
    }

    let discountAmount = 0;
    const rawCoupon = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';
    if (rawCoupon) {
      const { data: coupon, error: couponErr } = await db
        .from('zoal_coupons')
        .select('*')
        .ilike('code', rawCoupon)
        .eq('is_active', true)
        .maybeSingle();
      if (couponErr) return res.status(500).json({ error: 'Unable to validate coupon.' });
      if (!coupon) return res.status(400).json({ error: 'Coupon is invalid or inactive.' });
      const now = new Date();
      const start = coupon.start_date ? new Date(coupon.start_date) : null;
      const end = coupon.expiration_date ? new Date(coupon.expiration_date) : null;
      if (start && now < start) return res.status(400).json({ error: 'Coupon is not active yet.' });
      if (end && now > end) return res.status(400).json({ error: 'Coupon has expired.' });
      if (coupon.usage_limit !== null && coupon.usage_limit !== undefined && Number(coupon.usage_count || 0) >= Number(coupon.usage_limit)) {
        return res.status(400).json({ error: 'Coupon usage limit has been reached.' });
      }
      if (subtotal < Number(coupon.min_order_amount || 0)) {
        return res.status(400).json({ error: 'Minimum order amount for this coupon has not been reached.' });
      }
      discountAmount = coupon.discount_type === 'percentage'
        ? (subtotal * Number(coupon.discount_value)) / 100
        : Number(coupon.discount_value);
      if (coupon.discount_type === 'percentage' && coupon.max_discount_amount) {
        discountAmount = Math.min(discountAmount, Number(coupon.max_discount_amount));
      }
      discountAmount = Math.min(Math.max(0, Number.isFinite(discountAmount) ? discountAmount : 0), subtotal);
    }

    const now = new Date().toISOString();
    const { data: activeTaxRate, error: taxRateError } = await db
      .from('zoal_tax_rates')
      .select('id, name, rate_percentage, tax_type, start_date, end_date, is_active')
      .eq('is_active', true)
      .lte('start_date', now)
      .or(`end_date.is.null,end_date.gte.${now}`)
      .order('start_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (taxRateError) return res.status(500).json({ error: 'Unable to resolve tax configuration.' });
    if (!activeTaxRate) {
      return res.status(503).json({ error: 'Tax configuration is not available. Checkout is temporarily unavailable.' });
    }
    const ratePercentage = Number(activeTaxRate.rate_percentage);
    if (!Number.isFinite(ratePercentage) || ratePercentage < 0 || ratePercentage > 100) {
      return res.status(500).json({ error: 'Invalid tax configuration.' });
    }
    const taxableAmount = Math.max(0, subtotal - discountAmount);
    const taxAmount = activeTaxRate.tax_type === 'Exempt' || activeTaxRate.tax_type === 'Zero Rated'
      ? 0
      : Number((taxableAmount * ratePercentage / 100).toFixed(2));
    const totalAmount = Number((taxableAmount + taxAmount + shippingCost).toFixed(2));

    return res.json({
      success: true,
      subtotal: Number(subtotal.toFixed(2)),
      discountAmount: Number(discountAmount.toFixed(2)),
      shippingCost,
      taxAmount,
      totalAmount,
      tax: {
        id: activeTaxRate.id,
        name: activeTaxRate.name,
        type: activeTaxRate.tax_type,
        ratePercentage
      }
    });
  } catch (err: any) {
    console.error('Checkout quote error:', err?.message || err);
    return res.status(500).json({ error: 'Unable to calculate checkout totals.' });
  }
});

app.get('/api/support/tickets', authenticateRequest, supportModule.getTickets);
app.post('/api/support/tickets', authenticateRequest, supportModule.createTicket);
app.post('/api/support/tickets/:id/messages', authenticateRequest, supportModule.addMessage);
app.put('/api/support/tickets/:id', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), supportModule.updateTicket);
app.post('/api/support/tickets/:ticketId/attachments', authenticateRequest, storageUploadMiddleware, supportModule.uploadTicketAttachment);
app.get('/api/support/tickets/:ticketId/attachments/:attachmentId/download', authenticateRequest, supportModule.downloadTicketAttachment);

app.get('/api/support/kb', authenticateRequest, supportModule.getKBArticles);
app.post('/api/support/kb', authenticateRequest, requirePermission('can_manage_support'), supportModule.createKBArticle);
app.put('/api/support/kb/:id', authenticateRequest, requirePermission('can_manage_support'), supportModule.updateKBArticle);
app.delete('/api/support/kb/:id', authenticateRequest, requirePermission('can_manage_support'), supportModule.deleteKBArticle);
app.get('/api/support/staff', authenticateRequest, requirePermission('can_manage_support'), supportModule.getStaffRoster);
app.get('/api/support/logs', authenticateRequest, requirePermission('can_manage_support'), supportModule.getSupportLogs);
app.post('/api/support/logs', authenticateRequest, requirePermission('can_manage_support'), supportModule.createSupportLog);
app.get('/api/support/reports', authenticateRequest, requirePermission('can_manage_support'), supportModule.getSupportReports);


app.post('/api/support/ai-responder', authenticateRequest, requirePermission('can_manage_support'), async (req, res) => {
  const { query, persona, kbArticles, history } = req.body;
  const customerQuery = query || 'Inquiry regarding luxury order';
  const customPersona = persona || 'You are a premier, incredibly polite, and dignified hospitality concierge representing AL ZOAL luxury house.';

  const fallbackText = `Shukran for contacting AL ZOAL Customer Care. We have registered your inquiry regarding "${customerQuery.slice(0, 80)}" and our dedicated team is attending to your request immediately. Peace and blessings upon you.`;

  if (!process.env.GEMINI_API_KEY) {
    return res.json({
      success: true,
      reply: fallbackText,
      source: 'local-fallback',
      apiConfigured: false
    });
  }

  try {
    const kbContext = Array.isArray(kbArticles)
      ? kbArticles.map((k: any) => `[${k.title}]: ${k.content}`).join('\n')
      : '';
    const conversationHistory = Array.isArray(history)
      ? history.map((h: any) => `${h.sender || 'user'}: ${h.message || h.text || ''}`).join('\n')
      : '';

    const prompt = `System Persona:\n${customPersona}\n\nKnowledge Base:\n${kbContext}\n\nRecent Ticket History:\n${conversationHistory}\n\nCustomer Inquiry:\n${customerQuery}\n\nTask: Draft a polished, ultra-luxurious, helpful, and concise customer support reply as AL ZOAL VIP Concierge. Return only the response text.`;

    const interaction = await getAiClient().interactions.create({
      model: 'gemini-2.5-flash',
      input: prompt
    });

    const reply = interaction.output_text?.trim() || fallbackText;
    return res.json({
      success: true,
      reply,
      source: 'gemini-2.5-flash',
      apiConfigured: true
    });
  } catch (err: any) {
    console.warn('AI Responder generation note:', err?.message || err);
    return res.json({
      success: true,
      reply: fallbackText,
      source: 'fallback',
      apiConfigured: false,
      warning: err?.message
    });
  }
});

app.get('/api/support/teams', requirePermission('can_manage_support'), async (req, res) => {
  res.json({ team: [] });
});

// =========================================================================
//            ENTERPRISE SERVICES & INTEGRATION API ENDPOINTS
// =========================================================================

// CMS Routes
app.get('/api/cms', optionalAuthenticate, cmsModule.getCmsData);
app.put('/api/cms/pages/:id', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), cmsModule.updateCmsPage);

// Global Texts & Translations Routes
app.get('/api/texts', optionalAuthenticate, textsModule.getTexts);
app.post('/api/texts', authenticateRequest, requireRole(['owner', 'admin']), textsModule.createText);
app.put('/api/texts/:id', authenticateRequest, requireRole(['owner', 'admin']), textsModule.updateText);
app.delete('/api/texts/:id', authenticateRequest, requireRole(['owner', 'admin']), textsModule.deleteText);

// Regional Operations & Security Center Endpoints
app.get('/api/operations/health', operationsModule.getHealthData);
app.get('/api/operations/backups', operationsModule.getBackupData);
app.get('/api/operations/alerts', operationsModule.getAlertData);
app.get('/api/operations/certification', operationsModule.getCertificationData);

app.get('/api/admin/roster', authenticateRequest, requireRole(['admin', 'owner']), adminModule.getAdminRoster);
app.patch('/api/admin/roster/:id', authenticateRequest, requireRole(['admin', 'owner']), adminModule.updateAdminRole);
app.delete('/api/admin/roster/:id', authenticateRequest, requireRole(['admin', 'owner']), adminModule.revokeAdminAccess);
app.get('/api/admin/audit-logs', authenticateRequest, requireRole(['admin', 'owner']), adminModule.getAuditLogs);
app.get('/api/admin/active-sessions', authenticateRequest, requireRole(['admin', 'owner']), adminModule.getActiveSessions);
app.get('/api/admin/rbac-matrix', authenticateRequest, requireRole(['admin', 'owner']), adminModule.getRbacMatrix);
app.delete('/api/admin/sessions/:token', authenticateRequest, requireRole(['admin', 'owner']), adminModule.revokeSession);
app.post('/api/admin/invite', authenticateRequest, requireRole(['admin', 'owner']), adminModule.inviteAdmin);

// Homepage Heroes routes
app.get('/api/homepage-heroes', optionalAuthenticate, cmsModule.getHomepageHeroes);
app.post('/api/homepage-heroes', authenticateRequest, requireRole(['staff']), cmsModule.createHomepageHero);
app.put('/api/homepage-heroes/:id', authenticateRequest, requireRole(['staff']), cmsModule.updateHomepageHero);
app.delete('/api/homepage-heroes/:id', authenticateRequest, requireRole(['staff']), cmsModule.deleteHomepageHero);
app.post('/api/homepage-heroes/:id/duplicate', authenticateRequest, requireRole(['staff']), cmsModule.duplicateHomepageHero);

// Homepage Editorial Lookbook blocks routes
app.get('/api/homepage-editorial', optionalAuthenticate, cmsModule.getHomepageEditorialBlocks);
app.post('/api/homepage-editorial', authenticateRequest, requireRole(['staff']), cmsModule.createHomepageEditorialBlock);
app.put('/api/homepage-editorial/:id', authenticateRequest, requireRole(['staff']), cmsModule.updateHomepageEditorialBlock);
app.delete('/api/homepage-editorial/:id', authenticateRequest, requireRole(['staff']), cmsModule.deleteHomepageEditorialBlock);
app.post('/api/homepage-editorial/:id/duplicate', authenticateRequest, requireRole(['staff']), cmsModule.duplicateHomepageEditorialBlock);


// Marketing Automation Routes
app.get('/api/marketing-data', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.getMarketingData);
app.get('/api/marketing/campaigns', marketingModule.getCampaigns);
app.post('/api/marketing/campaigns', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.createCampaign);
app.put('/api/marketing/campaigns/:id', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.updateCampaign);
app.delete('/api/marketing/campaigns/:id', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.deleteCampaign);

app.get('/api/marketing/coupons', marketingModule.getCoupons);
app.post('/api/marketing/coupons', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.createCoupon);
app.put('/api/marketing/coupons/:id', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.updateCoupon);
app.delete('/api/marketing/coupons/:id', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.deleteCoupon);

app.post('/api/marketing/email', authenticateRequest, requireRole(['admin', 'manager', 'staff']), marketingModule.sendEmailCampaign);

// Legal Policy Routes
app.get('/api/legal/documents', optionalAuthenticate, legalModule.getLegalDocuments);
app.get('/api/legal/documents/:slugOrId', optionalAuthenticate, legalModule.getLegalDocumentBySlugOrId);
app.post('/api/legal/documents', authenticateRequest, requireRole(['admin', 'manager', 'staff', 'editor']), legalModule.createDocument);
app.post('/api/legal/documents/:id/versions', authenticateRequest, requireRole(['admin', 'manager', 'staff', 'editor']), legalModule.createVersion);
app.put('/api/legal/versions/:versionId', authenticateRequest, requireRole(['admin', 'manager', 'staff', 'editor']), legalModule.updateDraftVersion);
app.post('/api/legal/versions/:versionId/publish', authenticateRequest, requireRole(['admin', 'manager', 'staff', 'editor']), legalModule.publishVersion);
app.delete('/api/legal/documents/:id', authenticateRequest, requireRole(['admin']), legalModule.deleteDocument);

// Tax Management Routes
app.get('/api/taxes', authenticateRequest, taxModule.getTaxData);
app.put('/api/taxes/rates/:id', authenticateRequest, requireRole(['admin', 'manager', 'owner']), taxModule.updateTaxRate);

// AI Provider Gateway Routes
app.post('/api/ai/gateway/generate', authenticateRequest, aiGatewayGenerate);
app.post('/api/ai/gateway/batch', authenticateRequest, aiGatewayBatch);
app.get('/api/ai/gateway/status', authenticateRequest, requireRole(['owner', 'admin']), getAIProviderStatus);
app.post(
  '/api/ai/gateway/rotate',
  authenticateRequest,
  requireRole(['owner', 'admin']),
  rotateAIProviderKey
);
app.post(
  '/api/ai/gateway/disable',
  authenticateRequest,
  requireRole(['owner', 'admin']),
  disableAIProvider
);

// AI Workspace Routes
app.get('/api/ai/workspace', authenticateRequest, aiModule.getAiWorkspaceData);
app.post('/api/ai/workspace/logs', authenticateRequest, aiModule.logAiAction);

// AI Enterprise Translation Queue Routes
app.get('/api/ai/translations', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getTranslations);
app.post('/api/ai/translations/generate', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.generateAiTranslation);
app.put('/api/ai/translations/draft', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.updateTranslationDraft);
app.post('/api/ai/translations/submit', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.submitForReview);
app.post('/api/ai/translations/approve', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.approveTranslation);
app.post('/api/ai/translations/reject', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.rejectTranslation);
app.post('/api/ai/translations/publish', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.publishTranslation);
app.post('/api/ai/translations/rollback', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.rollbackTranslation);
app.get('/api/ai/translations/history', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getPublishHistory);
app.get('/api/ai/translations/compare', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.compareVersions);
app.post('/api/ai/translations/preview-publish', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.previewPublishTranslation);
app.delete('/api/ai/translations/:id', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.deleteTranslation);

// Phase 10 Enterprise Queue & Batch Routes
app.get('/api/ai/translations/queue', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getQueueJobs);
app.post('/api/ai/translations/queue/action', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.handleQueueAction);
app.post('/api/ai/translations/batch', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.createBatchTranslation);
app.get('/api/ai/translations/cache', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getCacheStats);
app.post('/api/ai/translations/cache/invalidate', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.invalidateCache);
app.get('/api/ai/translations/metrics', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getTranslationMetrics);
app.get('/api/ai/translations/export', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.exportTranslationReport);

// Phase 11 Enterprise Localization Intelligence & Continuous Sync Routes
app.get('/api/ai/translations/sync/health', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getLocalizationHealth);
app.get('/api/ai/translations/sync/tasks', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getLocalizationTasks);
app.post('/api/ai/translations/sync/tasks', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.createLocalizationTask);
app.post('/api/ai/translations/sync/tasks/update', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.updateLocalizationTask);
app.get('/api/ai/translations/sync/notifications', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getNotifications);
app.post('/api/ai/translations/sync/notifications/read', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.markNotificationsRead);
app.post('/api/ai/translations/sync/trigger-change', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.triggerSourceContentChange);
app.get('/api/ai/translations/sync/diff', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getContentDiff);
app.get('/api/ai/translations/sync/dependencies', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getDependencies);
app.get('/api/ai/translations/sync/reports', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getLocalizationReports);

// Phase 12 Enterprise Translation Quality Intelligence Routes
app.get('/api/ai/translations/quality/overview', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getQualityIntelligence);
app.get('/api/ai/translations/quality/prompts', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getPromptPerformance);
app.get('/api/ai/translations/quality/translators', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getTranslatorAnalytics);
app.get('/api/ai/translations/quality/reviewers', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getReviewerAnalytics);
app.get('/api/ai/translations/quality/learning', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getLearningInsights);
app.get('/api/ai/translations/quality/reports', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getQualityReports);
app.get('/api/ai/translations/quality/leaderboard', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getQualityLeaderboard);
app.get('/api/ai/translations/quality/alerts', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.getQualityAlerts);
app.get('/api/ai/translations/quality/export', authenticateRequest, requireRole(['staff', 'editor', 'manager', 'admin', 'owner']), aiTranslationsModule.exportQualityReport);

// Regional Analytics Routes
app.get('/api/analytics/regional', authenticateRequest, requireRole(['owner', 'admin']), analyticsModule.getRegionalAnalytics);

// KPI Engine Routes
// Keep KPI access aligned with the Admin Dashboard manager access policy.
app.get('/api/kpi', authenticateRequest, requireRole(['owner', 'admin', 'manager']), kpiModule.getKpiData);
app.post('/api/kpi/targets', authenticateRequest, requireRole(['owner', 'admin', 'manager']), kpiModule.setKpiTarget);
app.delete('/api/kpi/targets/:id', authenticateRequest, requireRole(['owner', 'admin', 'manager']), kpiModule.deleteKpiTarget);

// Growth Analytics Routes
app.get('/api/analytics/growth', authenticateRequest, requireRole(['owner', 'admin']), growthModule.getGrowthReports);

// Forecasting & Predictive Logistics Routes
app.get('/api/forecasting', authenticateRequest, requireRole(['owner', 'admin']), forecastingModule.getForecasts);

// Executive AI Briefing Routes
app.get('/api/ai/briefings', authenticateRequest, requireRole(['owner', 'admin']), briefingModule.getAiBriefings);

// Decision Simulation Routes
app.get('/api/simulation/models', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.getDecisionModels);
app.get('/api/simulation/runs', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.getSimulationRuns);
app.post('/api/simulation/runs', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.createSimulationRun);
app.post('/api/simulation/models', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.createDecisionModel);
app.put('/api/simulation/models/:id', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.updateDecisionModel);
app.delete('/api/simulation/models/:id', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.deleteDecisionModel);
app.delete('/api/simulation/runs/:id', authenticateRequest, requireRole(['owner', 'admin']), simulationModule.deleteSimulationRun);

// Enterprise System Health Monitor Routes
app.get('/api/admin/health', authenticateRequest, requireRole(['owner', 'admin']), healthMonitorModule.getSystemHealth);

// -------------------------------------------------------------
// ENTERPRISE WAREHOUSE & DISTRIBUTION HUBS API ROUTES
// -------------------------------------------------------------
app.get('/api/warehouses', warehousesModule.getWarehouses);
app.get('/api/warehouses/:id', warehousesModule.getWarehouseById);
app.post('/api/warehouses', authenticateRequest, requireRole(['admin', 'staff']), warehousesModule.createWarehouse);
app.put('/api/warehouses/:id', authenticateRequest, requireRole(['admin', 'staff']), warehousesModule.updateWarehouse);
app.delete('/api/warehouses/:id', authenticateRequest, requireRole(['admin', 'staff']), warehousesModule.deleteWarehouse);

// -------------------------------------------------------------
// ENTERPRISE BRANDS API ROUTES
// -------------------------------------------------------------
app.get('/api/brands', brandsModule.getBrands);
app.get('/api/brands/:id', brandsModule.getBrandById);
app.post('/api/brands', authenticateRequest, requireRole(['admin', 'staff']), brandsModule.createBrand);
app.patch('/api/brands/:id', authenticateRequest, requireRole(['admin', 'staff']), brandsModule.updateBrand);
app.put('/api/brands/:id', authenticateRequest, requireRole(['admin', 'staff']), brandsModule.updateBrand);
app.delete('/api/brands/:id', authenticateRequest, requireRole(['admin', 'staff']), brandsModule.deleteBrand);

// -------------------------------------------------------------
// ENTERPRISE PRODUCT IMPORT & SYNC VERIFICATION API ROUTES
// -------------------------------------------------------------
app.post('/api/admin/products/import', authenticateRequest, requireRole(['admin', 'staff']), productImportModule.executeProductionImport);
app.get('/api/admin/products/import/logs', authenticateRequest, requireRole(['admin', 'staff']), productImportModule.getImportLogs);
app.post('/api/admin/products/sync-verify', authenticateRequest, requireRole(['admin', 'staff']), productImportModule.syncAndVerifyProducts);

// -------------------------------------------------------------
// ENTERPRISE CUSTOMER CRM & INVITATION AUTHENTICATION API ROUTES
// -------------------------------------------------------------
app.post('/api/auth/invite/setup', crmModule.setupInvitePassword);
app.post('/api/auth/invite/verify', crmModule.verifyInviteToken);
app.get('/api/auth/invite/verify', crmModule.verifyInviteToken);

app.get('/api/admin/customers', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.getCustomers);
app.get('/api/staff/duty-status', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), staffModule.getDutyStatus);
app.put('/api/staff/duty-status', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), staffModule.updateDutyStatus);
app.get('/api/staff/logs', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), staffModule.getStaffLogs);
app.post('/api/staff/logs', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), staffModule.createStaffLog);

app.get('/api/admin/customers/:id', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.getCustomerById);
app.post('/api/admin/customers', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.createCustomer);
app.patch('/api/admin/customers/:id', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.updateCustomer);
app.post('/api/admin/customers/:id/status', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.updateCustomerStatus);
app.post('/api/admin/customers/:id/notes', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.addCustomerNote);
app.post('/api/admin/customers/:id/communications', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.addCustomerCommunication);
app.delete('/api/admin/customers/:id', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), crmModule.deleteOrDeactivateCustomer);

// =========================================================================
//            PRODUCT PERSISTENCE CRUD APIS
// =========================================================================

// Auth Callback Route for Supabase OAuth
app.get('/auth/callback', async (req, res) => {
  const code = req.query.code as string;
  const next = (req.query.next as string) || '/';
  const supabase = getSupabaseClient();

  if (code) {
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      return res.redirect(next);
    } catch (err: any) {
      console.error('❌ OAuth Callback Error:', err.message || err);
      return res.redirect(`/?error=${encodeURIComponent(err.message || 'Authentication failed')}`);
    }
  }

  res.redirect('/');
});

function getPgClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  return new Client({
    connectionString,
    ssl: pgSslOptions()
  });
}

async function handleProductMutation(req: express.Request, res: express.Response, mode: 'upsert' | 'patch') {
  const prod = req.body;
  const id = req.params.id || prod.id;
  if (!id) return res.status(400).json({ error: 'Missing product ID.' });
  
  const uuid = friendlyToUUID(id);
  const expectedUpdatedAt = prod.expectedUpdatedAt || prod.updated_at;
  
  const pgClient = getPgClient();
  if (!pgClient) return res.status(500).json({ error: 'Database connection not configured.' });

  try {
    await pgClient.connect();

    // 1. Check existence and current version
    const checkRes = await pgClient.query('SELECT updated_at, data FROM zoal_supabase_products WHERE id = $1', [uuid]);
    const exists = checkRes.rowCount > 0;
    const currentUpdatedAt = exists ? checkRes.rows[0].updated_at : null;
    const existingData = exists ? checkRes.rows[0].data : {};

    if (!exists) {
      if (mode === 'patch') {
        return res.status(404).json({ error: 'Product not found for patch.' });
      }
      // Creation Path
      const newUpdatedAt = new Date().toISOString();
      const insertQuery = `
        INSERT INTO zoal_supabase_products (id, friendly_id, name, category, price, is_active, data, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING
        RETURNING updated_at
      `;
      const insertRes = await pgClient.query(insertQuery, [
        uuid,
        prod.id || id,
        prod.name || 'Product',
        prod.category || 'Coffee',
        Number(prod.price) || 0,
        isProductStatusActive(prod.status),
        JSON.stringify({ ...prod, updated_at: newUpdatedAt }),
        newUpdatedAt
      ]);

      if (insertRes.rowCount === 1) {
        return res.json({ success: true, updatedAt: insertRes.rows[0].updated_at });
      } else {
        // Conflict on creation (race), just retry or return conflict
        return res.status(409).json({ error: 'PRODUCT_CONFLICT', message: 'Product created concurrently.' });
      }
    }

    // 2. Update Path - Concurrency Gate REQUIRED for existing products
    if (!expectedUpdatedAt) {
      return res.status(428).json({
        error: 'VERSION_REQUIRED',
        message: 'expectedUpdatedAt is required for product updates.'
      });
    }

    const newUpdatedAt = new Date().toISOString();
    const mergedData = mode === 'patch' ? { ...existingData, ...prod } : { ...prod };
    mergedData.updated_at = newUpdatedAt;

    // Use MILLISECOND precision epoch comparison for absolute atomic safety across JS/Postgres
    const updateQuery = `
      UPDATE zoal_supabase_products
      SET 
        name = $2,
        category = $3,
        price = $4,
        is_active = $5,
        data = $6,
        updated_at = $7
      WHERE id = $1 
        AND floor(extract(epoch from updated_at) * 1000) = floor(extract(epoch from $8::timestamptz) * 1000)
      RETURNING updated_at;
    `;
    
    const updateRes = await pgClient.query(updateQuery, [
      uuid,
      mergedData.name,
      mergedData.category || 'Coffee',
      Number(mergedData.price) || 0,
      isProductStatusActive(mergedData.status),
      JSON.stringify(mergedData),
      newUpdatedAt,
      expectedUpdatedAt
    ]);

    if (updateRes.rowCount === 1) {
      return res.json({ success: true, updatedAt: updateRes.rows[0].updated_at });
    } else {
      return res.status(409).json({
        error: 'PRODUCT_CONFLICT',
        message: 'This product was modified by another user.',
        currentUpdatedAt: currentUpdatedAt
      });
    }

  } catch (err: any) {
    console.error('Mutation Error:', err);
    return res.status(500).json({ error: err.message });
  } finally {
    try { await pgClient.end(); } catch (e) {}
  }
}

// Builds the catalog response. Wrapped below by a short cache so repeat storefront
// loads do not run two Supabase queries each time.
const handleGetProducts = async (req: any, res: any) => {
  const supabase = getServiceSupabaseClient() || getSupabaseClient();
  if (!supabase) {
    return res.json({ 
      products: PRODUCTS,
      pagination: {
        total: PRODUCTS.length,
        limit: 100,
        offset: 0,
        count: PRODUCTS.length,
        hasMore: false
      }
    });
  }

  // Enterprise Security & Performance: Extract pagination, sort and filter params
  const limit = Math.min(Number(req.query.limit) || 100, 1000); 
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const search = req.query.search ? String(req.query.search).trim() : null;
  const category = req.query.category ? String(req.query.category).trim() : null;
  const sortField = ['price', 'name', 'created_at', 'updated_at'].includes(String(req.query.sort)) 
    ? String(req.query.sort) 
    : 'created_at';
  const ascending = String(req.query.order).toUpperCase() === 'ASC';
  const includeNonPublic = canViewNonPublicProducts(req.user);

  try {
    let query = supabase
      .from('zoal_supabase_products')
      .select('data, updated_at', { count: 'exact' });

    if (search) {
      query = query.or(`name.ilike.%${search}%,friendly_id.ilike.%${search}%`);
    }

    if (category && category !== 'All') {
      query = query.eq('category', category);
    }

    query = query.order(sortField, { ascending });
    if (includeNonPublic) {
      query = query.range(offset, offset + limit - 1);
    }

    const { data: rows, count, error } = await query;

    if (error) {
      console.error('❌ Error in GET /api/products:', error.message || error);
      return res.status(503).json({ error: 'Catalog temporarily unavailable.' });
    }

    let visibleRows = rows || [];
    let publicTotal: number | null = null;
    if (!includeNonPublic) {
      visibleRows = visibleRows.filter(isProductRowPublic);
      publicTotal = visibleRows.length;
      visibleRows = visibleRows.slice(offset, offset + limit);
    }

    let products = visibleRows.map(row => ({ ...row.data, updated_at: row.updated_at, updatedAt: row.updated_at }));

    // Auto-seed table if empty (Development Only)
    if (products.length === 0 && !search && !category && offset === 0 && process.env.NODE_ENV !== 'production') {
      console.log('🌱 zoal_supabase_products table is empty. Seeding with default PRODUCTS list (Dev Only)...');
      for (const prod of PRODUCTS) {
        const uuid = friendlyToUUID(prod.id);
        await supabase
          .from('zoal_supabase_products')
          .upsert({
            id: uuid,
            friendly_id: prod.id,
            name: prod.name,
            category: prod.category,
            price: Number(prod.price) || 0,
            is_active: prod.status !== 'Hidden' && prod.status !== 'Archived',
            data: prod,
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });
      }
      console.log('✅ Default PRODUCTS seeded successfully!');
      
      const { data: reSelectRows } = await supabase
        .from('zoal_supabase_products')
        .select('data, updated_at')
        .order(sortField, { ascending })
        .range(offset, offset + limit - 1);
      
      if (reSelectRows) {
        products = reSelectRows.map(row => ({ ...row.data, updated_at: row.updated_at, updatedAt: row.updated_at }));
      }
    }

    // Fallback if still empty (Production or Dev with errors) to avoid blank page
    if (products.length === 0 && !search && !category && offset === 0) {
      products = PRODUCTS.slice(offset, offset + limit);
    }

    // Enrich with canonical relational inventory from zoal_inventory
    try {
      const { data: invRows } = await supabase.from('zoal_inventory').select('*');
      if (invRows && invRows.length > 0) {
        const invMap = new Map<string, any>();
        invRows.forEach(inv => {
          if (inv.product_id) invMap.set(inv.product_id, inv);
        });

        products = products.map(prod => {
          if (!prod) return prod;
          const pId = prod.id || prod.friendly_id;
          const uuid = friendlyToUUID(pId);
          const inv = invMap.get(uuid) || invMap.get(pId);

          const quantity = inv ? Number(inv.quantity) : (prod.inventory !== undefined ? Number(prod.inventory) : 20);
          const reserved_quantity = inv ? Number(inv.reserved_quantity || 0) : 0;
          const available_stock = Math.max(0, quantity - reserved_quantity);
          const min_stock = inv && inv.min_stock !== null ? Number(inv.min_stock) : 5;
          const max_stock = inv && inv.max_stock !== null ? Number(inv.max_stock) : null;
          const warehouse_id = inv ? inv.warehouse_id : 'a1111111-1111-1111-1111-111111111111';

          return {
            ...prod,
            inventory: available_stock, // For legacy frontend consumers
            quantity,
            reserved_quantity,
            available_stock,
            min_stock,
            minStock: min_stock,
            max_stock,
            maxStock: max_stock,
            warehouse_id
          };
        });
      }
    } catch (invErr) {
      console.warn('⚠️ Could not enrich products with zoal_inventory:', invErr);
    }

    const total = includeNonPublic
      ? (count !== null ? count : products.length)
      : (publicTotal !== null ? publicTotal : products.length);

    return res.json({ 
      products,
      pagination: {
        total,
        limit,
        offset,
        count: products.length,
        hasMore: total > offset + products.length
      }
    });
  } catch (err: any) {
    console.error('❌ Error in GET /api/products:', err.message || err);
    return res.status(503).json({ error: 'Catalog temporarily unavailable.' });
  }
};

// Public catalog route with a short cache. Filtered, paginated and authenticated
// requests always hit the database so admin and search results stay exact.
app.get('/api/products', optionalAuthenticate, async (req, res) => {
  const q = req.query as any;
  const cacheable = !q.search && !q.category && (Number(q.offset) || 0) === 0 && !req.headers.authorization;
  if (!cacheable) {
    return handleGetProducts(req, res);
  }

  const key = `public:products:${q.limit || 100}:${q.sort || 'created_at'}:${q.order || ''}`;
  const buildPayload = () => new Promise<{ statusCode: number; body: any }>((resolve, reject) => {
    const capture = {
      statusCode: 200,
      status(code: number) { capture.statusCode = code; return capture; },
      json(body: any) { resolve({ statusCode: capture.statusCode, body }); return capture; }
    };
    Promise.resolve(handleGetProducts(req, capture as any)).catch(reject);
  });

  try {
    const payload = await getCachedJson(key, 20_000, 5 * 60_000, () =>
      buildPayload().then((result) => {
        if (result.statusCode >= 400) {
          const error: any = new Error('Catalog temporarily unavailable.');
          error.payload = result;
          throw error;
        }
        return result;
      })
    );
    return res.status(payload.statusCode).json(payload.body);
  } catch (err: any) {
    if (err?.payload) {
      return res.status(err.payload.statusCode).json(err.payload.body);
    }
    return res.status(503).json({ error: 'Catalog temporarily unavailable.' });
  }
});

app.post('/api/products', authenticateRequest, requireRole(['admin', 'staff']), invalidateCatalogOnSuccess, (req, res) => handleProductMutation(req, res, 'upsert'));

app.put('/api/products', authenticateRequest, requireRole(['admin', 'staff']), invalidateCatalogOnSuccess, (req, res) => handleProductMutation(req, res, 'upsert'));

app.put('/api/products/:id', authenticateRequest, requireRole(['admin', 'staff']), invalidateCatalogOnSuccess, (req, res) => handleProductMutation(req, res, 'upsert'));

app.patch('/api/products', authenticateRequest, requireRole(['admin', 'staff']), (req, res) => handleProductMutation(req, res, 'patch'));

app.patch('/api/products/:id', authenticateRequest, requireRole(['admin', 'staff']), (req, res) => handleProductMutation(req, res, 'patch'));

function extractStorageUrls(obj: any): { bucket: string; path: string }[] {
  const urls: { bucket: string; path: string }[] = [];
  function traverse(item: any) {
    if (!item) return;
    if (typeof item === 'string') {
      const objMatch = item.match(/\/storage\/v1\/object\/public\/([^/]+)\/([^?#]+)/);
      const renderMatch = item.match(/\/storage\/v1\/render\/image\/public\/([^/]+)\/([^?#]+)/);
      const match = objMatch || renderMatch;
      if (match) {
        const bucket = match[1];
        const rawPath = match[2];
        try {
          const decodedPath = decodeURIComponent(rawPath);
          urls.push({ bucket, path: decodedPath });
        } catch (e) {
          urls.push({ bucket, path: rawPath });
        }
      }
    } else if (Array.isArray(item)) {
      for (const val of item) {
        traverse(val);
      }
    } else if (typeof item === 'object') {
      for (const key of Object.keys(item)) {
        traverse(item[key]);
      }
    }
  }
  traverse(obj);
  return urls;
}

app.delete('/api/products/:id', authenticateRequest, requireRole(['admin', 'staff']), invalidateCatalogOnSuccess, async (req, res) => {
  const serviceSupabase = getServiceSupabaseClient();
  if (!serviceSupabase) {
    return res.status(500).json({ error: 'Database is not configured.' });
  }

  const { id } = req.params;
  const uuid = friendlyToUUID(id);

  try {
    // Read the complete product before deleting database record
    let extractedUrls: { bucket: string; path: string }[] = [];
    try {
      const { data: existingProd, error: fetchError } = await serviceSupabase
        .from('zoal_supabase_products')
        .select('data')
        .eq('id', uuid)
        .maybeSingle();

      if (fetchError) {
        console.error(`[Cleanup] Error fetching product for storage cleanup (Product ID: ${id}):`, fetchError.message || fetchError);
      } else if (existingProd && existingProd.data) {
        // Extract & convert public URLs into storage paths
        extractedUrls = extractStorageUrls(existingProd.data);
      }
    } catch (err: any) {
      console.error(`[Cleanup] Exception during product pre-delete fetch (Product ID: ${id}):`, err.message || err);
    }

    // Group files by bucket and call supabase.storage.from(bucket).remove([...])
    if (extractedUrls.length > 0) {
      const grouped: Record<string, string[]> = {};
      for (const item of extractedUrls) {
        if (ALLOWED_STORAGE_BUCKETS.includes(item.bucket)) {
          if (!grouped[item.bucket]) {
            grouped[item.bucket] = [];
          }
          if (!grouped[item.bucket].includes(item.path)) {
            grouped[item.bucket].push(item.path);
          }
        }
      }

      for (const bucket of Object.keys(grouped)) {
        const paths = grouped[bucket];
        try {
          const { data: deleteData, error: deleteError } = await serviceSupabase
            .storage
            .from(bucket)
            .remove(paths);

          if (deleteError) {
            console.error(`❌ [Cleanup] Error deleting storage files from bucket: ${bucket}. Product ID: ${id}. Error:`, deleteError.message || deleteError);
          } else {
            console.log(`✅ [Cleanup] Deleted ${paths.length} storage files
Bucket: ${bucket}
Product ID: ${id} (UUID: ${uuid})
Deleted paths:
${paths.map(p => ` - ${p}`).join('\n')}`);
          }
        } catch (err: any) {
          console.error(`❌ [Cleanup] Exception deleting storage files from bucket: ${bucket}. Product ID: ${id}. Exception:`, err.message || err);
        }
      }
    } else {
      console.log(`ℹ️ [Cleanup] No associated storage assets found for product: ${id}`);
    }

    // Continue with existing database delete logic
    const { data, error } = await serviceSupabase
      .from('zoal_supabase_products')
      .delete()
      .eq('id', uuid)
      .select('id');

    if (error) {
      console.error('❌ Error in DELETE /api/products:', error.message || error);
      return res.status(500).json({ error: error.message || String(error) });
    }

    if (!data || data.length === 0) {
      return res.json({ success: true, message: 'Product deleted or not found in database.' });
    }

    // Log the deletion activity for audit compliance
    const actingUserId = (req as any).user?.id || null;
    const actingUserEmail = (req as any).user?.email || null;
    await logActivityAsync(
      actingUserId,
      actingUserEmail,
      `DELETED PRODUCT: ${id} (UUID: ${uuid})`,
      req.ip || '127.0.0.1',
      req.headers['user-agent'] || 'backend-service'
    );

    return res.json({ success: true });
  } catch (err: any) {
    console.error('❌ Error in DELETE /api/products:', err.message || err);
    return res.status(500).json({ error: err.message || String(err) });
  }
});

// Mount additional API routes previously routed only via Vercel config
app.get('/api/cms/settings', cmsModule.getCmsSettings);
app.put('/api/cms/settings/:key', authenticateRequest, requireRole(['staff', 'manager', 'admin', 'owner']), cmsModule.upsertCmsSetting);
app.use(cmsSeoApp);
app.all('/api/categories', (req, res, next) => Promise.resolve(categoriesHandler(req, res)).catch(next));
app.all('/api/inventory', (req, res, next) => Promise.resolve(inventoryHandler(req, res)).catch(next));
app.all('/api/customer-invoices', (req, res, next) => Promise.resolve(customerInvoicesHandler(req, res)).catch(next));
app.all('/api/orders/my-orders', (req, res, next) => Promise.resolve(customerOrdersHandler(req, res)).catch(next));
app.all('/api/admin/dashboard-analytics', (req, res, next) => Promise.resolve(dashboardAnalyticsHandler(req, res)).catch(next));
app.all('/api/blog/cron/process-schedules', (req, res, next) => Promise.resolve(processSchedulesHandler(req, res)).catch(next));
app.get('/api/payments/config', (req, res, next) => Promise.resolve(paymentsHandler(req, res)).catch(next));
app.post('/api/payments/record', (req, res, next) => Promise.resolve(paymentsHandler(req, res)).catch(next));

// Vite & Static file serving setup
async function startServer() {
  // Initialize local file-based database safely
  await initializeEmailDb();

  // Initialize branding database tables and settings row
  // Ensure required data exists (safe DML only)
  await ensureBrandingRowExists();

  // Sync seed users to active database (Supabase) asynchronously
  // Seeding disabled in Supabase migration

  // Never allow unmatched /api/* requests to fall through to Vite or SPA HTML fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    // Custom SPA fallback handler for development to enable server-side SEO rendering
    app.get('*', async (req, res, next) => {
      // Strictly skip API routes and static assets
      if (req.path.startsWith('/api') || req.path.includes('.')) {
        return next();
      }
      try {
        const template = await fs.promises.readFile(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformedTemplate = await vite.transformIndexHtml(req.url, template);
        const { html, status } = await injectServerSEO(transformedTemplate, req);
        const headers: Record<string, string> = { 'Content-Type': 'text/html' };
        if (status === 503) headers['Retry-After'] = '120';
        if (status !== 200) headers['Cache-Control'] = 'no-store';
        res.status(status).set(headers).end(html);
      } catch (err: any) {
        vite.ssrFixStacktrace(err);
        next(err);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Implement high-performance, immutable caching for hashed production assets
    app.use(express.static(distPath, {
      maxAge: '1y',
      immutable: true,
      index: false, // Prevent serving static index.html directly so our get('*') handler can render SEO
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
        }
      }
    }));
    app.get('*', async (req, res, next) => {
      // Strictly skip API routes
      if (req.path.startsWith('/api')) {
        return next();
      }
      try {
        const templatePath = path.join(distPath, 'index.html');
        const template = await fs.promises.readFile(templatePath, 'utf-8');
        const { html, status } = await injectServerSEO(template, req);
        const headers: Record<string, string> = { 'Content-Type': 'text/html' };
        if (status === 503) headers['Retry-After'] = '120';
        if (status !== 200) headers['Cache-Control'] = 'no-store';
        res.status(status).set(headers).end(html);
      } catch (err: any) {
        next(err);
      }
    });
  }

  if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`);
      void warmSeoData();
    });
    server.on('error', (err) => {
      console.error('Server listen error:', err);
    });
  }
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

export default app;
