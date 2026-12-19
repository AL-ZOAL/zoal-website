/**
 * Checks if the request Origin matches the request Host and expected protocol.
 * The full host (name and port) is compared, so look-alike origins such as
 * https://zoal.com.evil.com are rejected. Malformed origins are rejected.
 */
export function isTrustedOrigin(origin: string, host: string, protocol: string): boolean {
  try {
    const parsed = new URL(origin);
    const expectedProtocol = `${protocol.replace(/:+$/, '').toLowerCase()}:`;
    return parsed.protocol === expectedProtocol && parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
