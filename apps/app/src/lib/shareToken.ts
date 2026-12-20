// The long share links, /share/profile/<token>: none is made any more (the short ones replaced them on 2026-12-17,
// lib/shareLink.ts), but those already sent or saved in Zoho still open.
//   2026-12-16 to 17: <worker_profiles.id>-<HMAC-SHA256(SHARE_LINK_KEY, the id) in lower-case hex>, permanent
//   before: an encrypted user id and expiry, 30 days
import crypto from 'crypto';

/** Who a share link is for, as a worker_profiles `where`. */
export type ShareTarget = { shareCode: string } | { id: string } | { userId: string };

const MIN_KEY_LENGTH = 32;

/** The code for a worker profile; null (and logged) without a usable key: no such link opens. */
function permanentCode(workerProfileId: string): Buffer | null {
  const key = process.env.SHARE_LINK_KEY?.trim() ?? '';
  if (key.length < MIN_KEY_LENGTH) {
    console.error(`SHARE_LINK_KEY missing or shorter than ${MIN_KEY_LENGTH} characters; the long share links are off`);
    return null;
  }
  return crypto.createHmac('sha256', key).update(workerProfileId).digest();
}

/** Who a share token opens, or null: a wrong code, or an old token that is invalid or expired. */
export function verifyShareToken(token: string): ShareTarget | null {
  return verifyPermanentToken(token) ?? verifyExpiringToken(token);
}

function verifyPermanentToken(token: string): ShareTarget | null {
  const m = /^(.+)-([0-9a-f]{64})$/.exec(token);
  if (!m) return null;
  const id = m[1]!;
  const expected = permanentCode(id);
  return expected && crypto.timingSafeEqual(Buffer.from(m[2]!, 'hex'), expected) ? { id } : null;
}

// ---- The links before 2026-12-16: an AES-256-GCM token of "userId|expiresAt", 30 days. Remove everything below once the
// last one has expired (2027-01-15).
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const SECRET_KEY = crypto
  .createHash('sha256')
  .update(process.env.NEXTAUTH_SECRET || 'your-secret-key-change-this')
  .digest();

function verifyExpiringToken(token: string): ShareTarget | null {
  try {
    // Decode from base64url
    const combined = Buffer.from(token, 'base64url');

    // Check minimum length (IV + authTag + at least 1 byte encrypted)
    if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH + 1) {
      return null;
    }

    // Extract components
    const iv = combined.slice(0, IV_LENGTH);
    const authTag = combined.slice(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const encrypted = combined.slice(IV_LENGTH + AUTH_TAG_LENGTH);

    // Create decipher
    const decipher = crypto.createDecipheriv('aes-256-gcm', SECRET_KEY, iv, { authTagLength: AUTH_TAG_LENGTH });
    decipher.setAuthTag(authTag);

    // Decrypt
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]).toString('utf8');

    // Parse payload: userId|expiresAt
    const parts = decrypted.split('|');
    if (parts.length !== 2) {
      return null;
    }

    const [userId, expiresAtStr] = parts;
    const expiresAt = parseInt(expiresAtStr, 10);

    // Validate expiration timestamp
    if (isNaN(expiresAt)) {
      return null;
    }

    // Check if token has expired
    if (Date.now() > expiresAt) {
      return null; // Token expired
    }

    return { userId };
  } catch (error) {
    // Token is invalid, corrupted, or decryption failed
    return null;
  }
}
