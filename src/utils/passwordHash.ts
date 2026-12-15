export function generateSaltHex(bytes = 12): string {
  const buf = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashSecretWithSalt(
  secret: string,
  salt: string,
): Promise<string> {
  const clean = secret;
  if (!clean) return '';
  const payload = `${salt}:${clean}`;
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.subtle.digest === 'function'
  ) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for restricted non-secure contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifySecretAgainstMember(
  candidate: string,
  plainStored?: string,
  hashStored?: string,
  saltStored?: string,
): Promise<boolean> {
  if (!candidate) return false;
  if (plainStored && plainStored.length > 0) {
    return plainStored === candidate;
  }
  if (hashStored && saltStored) {
    const computed = await hashSecretWithSalt(candidate, saltStored);
    return computed === hashStored;
  }
  return false;
}
