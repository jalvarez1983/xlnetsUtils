// Cifrado con WebCrypto: clave derivada con PBKDF2-SHA256 y datos cifrados con AES-GCM.

export const KDF = "PBKDF2-SHA256";
export const ITERATIONS = 310000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function toBase64(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

export function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}

export async function deriveKey(password, salt, iterations = ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function exportRawKey(key) {
  return toBase64(await crypto.subtle.exportKey("raw", key));
}

export async function importRawKey(base64) {
  return crypto.subtle.importKey("raw", fromBase64(base64), "AES-GCM", true, ["encrypt", "decrypt"]);
}

export async function encryptJSON(key, value) {
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(value)));
  return { iv: toBase64(iv), data: toBase64(data) };
}

/** Lanza un error si la clave no es la correcta o los datos están alterados. */
export async function decryptJSON(key, { iv, data }) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv) }, key, fromBase64(data));
  return JSON.parse(decoder.decode(plain));
}

export async function encryptWithPassword(password, value) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return { kdf: KDF, iterations: ITERATIONS, salt: toBase64(salt), ...(await encryptJSON(key, value)) };
}

export async function decryptWithPassword(password, blob) {
  const key = await deriveKey(password, fromBase64(blob.salt), blob.iterations ?? ITERATIONS);
  return decryptJSON(key, blob);
}
