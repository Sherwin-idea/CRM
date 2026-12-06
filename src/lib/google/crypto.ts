import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Scrambles Google keys before they're stored, using AES-256-GCM.
// The key (GOOGLE_TOKEN_KEY, 32 random bytes written as base64) lives only in Vercel and .env.local,
// so a copy of the database alone is useless to anyone.

function keyBytes(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error("GOOGLE_TOKEN_KEY must be 32 bytes written as base64. See README.");
  return key;
}

/** "v1.<iv>.<tag>.<ciphertext>" (all base64url). */
export function encrypt(plain: string, base64Key: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(base64Key), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decrypt(sealed: string, base64Key: string): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Stored Google key is in an unknown format.");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(base64Key), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
