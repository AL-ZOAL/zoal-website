import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isTrustedOrigin } from '../../backend/csrf_origin.ts';

test('CSRF origin check compares host and protocol, not a substring', () => {
  const backend = fs.readFileSync(new URL('../../backend/security.ts', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../../backend/security.ts', import.meta.url), 'utf8');
  for (const source of [backend, server]) {
    assert.doesNotMatch(source, /!origin\.includes\(host\)/);
    assert.match(source, /isTrustedOrigin\(origin, host, requestProtocol\(req\)\)/);
  }
});

test('trusted same-origin request passes', () => {
  assert.equal(isTrustedOrigin('https://zoal.com', 'zoal.com', 'https'), true);
  assert.equal(isTrustedOrigin('https://ZOAL.com', 'zoal.com', 'https'), true);
});

test('look-alike, wrong protocol, wrong port and untrusted origins are rejected', () => {
  assert.equal(isTrustedOrigin('https://zoal.com.evil.com', 'zoal.com', 'https'), false);
  assert.equal(isTrustedOrigin('https://evilzoal.com', 'zoal.com', 'https'), false);
  assert.equal(isTrustedOrigin('http://zoal.com', 'zoal.com', 'https'), false);
  assert.equal(isTrustedOrigin('https://zoal.com:8443', 'zoal.com', 'https'), false);
  assert.equal(isTrustedOrigin('https://zoal.com', 'zoal.com:8443', 'https'), false);
  assert.equal(isTrustedOrigin('https://other.com', 'zoal.com', 'https'), false);
});

test('malformed origins are rejected', () => {
  assert.equal(isTrustedOrigin('not a url', 'zoal.com', 'https'), false);
  assert.equal(isTrustedOrigin('null', 'zoal.com', 'https'), false);
  assert.equal(isTrustedOrigin('', 'zoal.com', 'https'), false);
});

test('both security modules derive protocol from the proxy header', () => {
  const backend = fs.readFileSync(new URL('../../backend/security.ts', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../../backend/security.ts', import.meta.url), 'utf8');
  for (const source of [backend, server]) {
    assert.match(source, /function requestProtocol\(req: Request\): string/);
    assert.match(source, /if \(forwarded === 'https' \|\| forwarded === 'http'\) return forwarded;/);
  }
});
