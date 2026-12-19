/**
 * TLS options for PostgreSQL connections.
 * Certificates are verified by default so a man-in-the-middle cannot read
 * database traffic. Set DATABASE_SSL_CA to pin a private certificate authority
 * (newlines may be written as \n). Set PG_SSL_REJECT_UNAUTHORIZED=false only
 * for a local or self-signed test database. That opt-out is ignored when
 * NODE_ENV is production.
 */
export function pgSslOptions(): { rejectUnauthorized: boolean; ca?: string } {
  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n').trim();
  const isProduction = process.env.NODE_ENV === 'production';
  const rejectUnauthorized = isProduction || process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false';
  return ca ? { rejectUnauthorized, ca } : { rejectUnauthorized };
}
