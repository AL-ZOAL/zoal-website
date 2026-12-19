import type { IncomingMessage, ServerResponse } from 'http';

const VERIFICATION_BODY = 'google-site-verification: google0d9d46bca7e8a41e.html';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('Content-Length', String(Buffer.byteLength(VERIFICATION_BODY)));
  res.end(VERIFICATION_BODY);
}
