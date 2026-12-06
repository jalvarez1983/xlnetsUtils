// Almacenamiento de la extensión (storage.local y storage.session de la API de extensiones).
//
// storage.local:
//   schema   → 2
//   users    → lista de usuarios (solo si NO hay contraseña maestra)
//   vault    → { kdf, iterations, salt, iv, data } lista cifrada (si hay contraseña maestra)
//   lastUsed → { id, transform } último usuario usado (para el atajo de teclado)
// storage.session (en memoria, se borra al cerrar el navegador):
//   vaultKey → clave AES de la sesión desbloqueada

import { api } from "./browser.js";
import {
  ITERATIONS,
  KDF,
  decryptJSON,
  deriveKey,
  encryptJSON,
  exportRawKey,
  fromBase64,
  importRawKey,
  randomBytes,
  toBase64,
} from "./crypto.js";
import { SCHEMA, isValidUser, normalizeUser } from "./users.js";

const local = () => api.storage.local;
const session = () => api.storage.session;
const LEGACY_KEY = "usuarios";

/**
 * Pasa los usuarios del localStorage del popup (versiones ≤ 3.0) a storage.local.
 * Solo si todavía no hay datos nuevos; devuelve cuántos usuarios se han migrado.
 */
export async function migrateLegacy(legacyStorage) {
  const raw = legacyStorage.getItem(LEGACY_KEY);
  if (raw === null) return 0;
  const current = await local().get(["users", "vault"]);
  if (current.users || current.vault) return 0;
  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    return 0;
  }
  if (!Array.isArray(list)) return 0;
  const users = list.filter(isValidUser).map(normalizeUser);
  await local().set({ schema: SCHEMA, users });
  legacyStorage.removeItem(LEGACY_KEY);
  return users.length;
}

async function sessionKey() {
  const { vaultKey } = await session().get("vaultKey");
  return vaultKey ? importRawKey(vaultKey) : null;
}

/** Estado actual: { encrypted, locked, users }. */
export async function loadState() {
  const { users, vault } = await local().get(["users", "vault"]);
  if (!vault) {
    return { encrypted: false, locked: false, users: (users ?? []).filter(isValidUser).map(normalizeUser) };
  }
  const key = await sessionKey();
  if (key) {
    try {
      const data = await decryptJSON(key, vault);
      return { encrypted: true, locked: false, users: data.users.map(normalizeUser) };
    } catch {
      await session().remove("vaultKey");
    }
  }
  return { encrypted: true, locked: true, users: [] };
}

/** Guarda la lista (cifrada si hay contraseña maestra). Devuelve false si está bloqueada. */
export async function saveUsers(users) {
  const { vault } = await local().get("vault");
  if (!vault) {
    await local().set({ schema: SCHEMA, users });
    return true;
  }
  const key = await sessionKey();
  if (!key) return false;
  const encrypted = await encryptJSON(key, { users });
  await local().set({ schema: SCHEMA, vault: { ...vault, ...encrypted } });
  return true;
}

/** Desbloquea con la contraseña maestra. Lanza un error si no es correcta. */
export async function unlock(password) {
  const { vault } = await local().get("vault");
  if (!vault) throw new Error("no-vault");
  const key = await deriveKey(password, fromBase64(vault.salt), vault.iterations);
  const data = await decryptJSON(key, vault);
  await session().set({ vaultKey: await exportRawKey(key) });
  return data.users.map(normalizeUser);
}

export async function lock() {
  await session().remove("vaultKey");
}

/** Activa la contraseña maestra (o la cambia, si ya estaba activada y desbloqueada). */
export async function enableEncryption(password, users) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  const encrypted = await encryptJSON(key, { users });
  await local().set({
    schema: SCHEMA,
    vault: { kdf: KDF, iterations: ITERATIONS, salt: toBase64(salt), ...encrypted },
  });
  await local().remove("users");
  await session().set({ vaultKey: await exportRawKey(key) });
}

/** Quita la contraseña maestra (pide la actual) y vuelve a guardar la lista sin cifrar. */
export async function disableEncryption(password) {
  const users = await unlock(password);
  await local().set({ schema: SCHEMA, users });
  await local().remove("vault");
  await session().remove("vaultKey");
  return users;
}

/** Borra todos los datos (para quien ha olvidado la contraseña maestra). */
export async function resetAll() {
  await local().clear();
  await session().clear();
}

export async function getLastUsed() {
  const { lastUsed } = await local().get("lastUsed");
  return lastUsed ?? null;
}

export async function setLastUsed(lastUsed) {
  await local().set({ lastUsed });
}
