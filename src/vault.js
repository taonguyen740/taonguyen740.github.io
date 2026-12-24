// The private photos as one encrypted file, shared by the page and tools/lock-photos.mjs.
// File:    salt (16) | iv (12) | AES-256-GCM ciphertext
// Content: header length (uint32) | JSON [{ line, cutout, type, size }] | the images, back to back
const ITERATIONS = 600_000;

/** Forgive capitals, accents and spacing, which phone keyboards change. */
export const normalize = (text) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

async function deriveKey(passphrase, salt, usage) {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalize(passphrase)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, raw, { name: "AES-GCM", length: 256 }, false, [usage]);
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** photos: [{ line, cutout, type, bytes }] */
export async function lock(photos, passphrase) {
  const header = new TextEncoder().encode(JSON.stringify(photos.map(({ bytes, ...info }) => ({ ...info, size: bytes.length }))));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, header.length);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, "encrypt");
  const plain = concat([length, header, ...photos.map((p) => p.bytes)]);
  return concat([salt, iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain))]);
}

/** Rejects with an OperationError when the passphrase is wrong. */
export async function unlock(file, passphrase) {
  const key = await deriveKey(passphrase, file.slice(0, 16), "decrypt");
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: file.slice(16, 28) }, key, file.slice(28)));
  let at = 4 + new DataView(plain.buffer).getUint32(0);
  const header = JSON.parse(new TextDecoder().decode(plain.subarray(4, at)));
  return header.map(({ size, ...info }) => ({ ...info, bytes: plain.slice(at, (at += size)) }));
}
