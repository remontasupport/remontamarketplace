// The share link's token (/share/profile/<token>), permanent since 2026-12-16 (share-link-app):
//   <worker_profiles.id>-<code>, code = HMAC-SHA256(SHARE_LINK_KEY, the id) in lower-case hex.
// n8n builds the same link and saves it in Zoho, so the recipe and the key are a contract with it: change either and
// every saved link stops opening. The id is public (the marketing site's worker list), the code is what opens a profile.
import crypto from 'crypto';

/** Who a share link is for, as a worker_profiles `where`: the links before 2026-12-16 carry the user id. */
export type ShareTarget = { id: string } | { userId: string };

const MIN_KEY_LENGTH = 32;

/** The code for a worker profile; null (and logged) without a usable key: no link is made and none opens. */
function shareCode(workerProfileId: string): Buffer | null {
  const key = process.env.SHARE_LINK_KEY?.trim() ?? '';
  if (key.length < MIN_KEY_LENGTH) {
    console.error(`SHARE_LINK_KEY missing or shorter than ${MIN_KEY_LENGTH} characters; share links are off`);
    return null;
  }
  return crypto.createHmac('sha256', key).update(workerProfileId).digest();
}

/** A worker's share token: always the same one. Null without a usable SHARE_LINK_KEY. */
export function shareTokenFor(workerProfileId: string): string | null {
  const code = shareCode(workerProfileId);
  return code && `${workerProfileId}-${code.toString('hex')}`;
}

/** Who a share token opens, or null: a wrong code, or an old token that is invalid or expired. */
export function verifyShareToken(token: string): ShareTarget | null {
  return verifyPermanentToken(token) ?? verifyExpiringToken(token);
}

function verifyPermanentToken(token: string): ShareTarget | null {
  const m = /^(.+)-([0-9a-f]{64})$/.exec(token);
  if (!m) return null;
  const id = m[1]!;
  const expected = shareCode(id);
  return expected && crypto.timingSafeEqual(Buffer.from(m[2]!, 'hex'), expected) ? { id } : null;
}

// ---- The links before 2026-12-16: an AES-256-GCM token of "userId|expiresAt", 30 days. None is made any more: remove
// everything below once the last one has expired (30 days after this is in production).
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
