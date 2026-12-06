// Funciones puras sobre la lista de usuarios (sin APIs de Chrome: se prueban en Node).

export const ENVS = ["des", "pru"];
export const EXPORT_FORMAT = "xlnetsUtils";
export const SCHEMA = 2;

function newId() {
  return crypto.randomUUID();
}

export function isValidUser(user) {
  return Boolean(user) && typeof user.username === "string" && typeof user.password === "string";
}

/** Completa y limpia un usuario: id, alias, entorno ("" = todos) y favorito. */
export function normalizeUser(user) {
  return {
    id: typeof user.id === "string" && user.id ? user.id : newId(),
    username: user.username.trim(),
    password: user.password,
    alias: typeof user.alias === "string" ? user.alias.trim() : "",
    env: ENVS.includes(user.env) ? user.env : "",
    favorite: Boolean(user.favorite),
  };
}

/** Dos usuarios son el mismo si coinciden nombre (sin distinguir mayúsculas) y entorno. */
export function sameUser(a, b) {
  return a.username.toLowerCase() === b.username.toLowerCase() && (a.env || "") === (b.env || "");
}

export function findDuplicate(users, candidate, ignoreId = null) {
  return users.find((u) => u.id !== ignoreId && sameUser(u, candidate)) ?? null;
}

/**
 * Añade los usuarios importados a los existentes. Si ya existe (mismo nombre y entorno),
 * actualiza su contraseña y, si el fichero trae alias, también el alias.
 */
export function mergeUsers(existing, incoming) {
  const users = existing.map((u) => ({ ...u }));
  let added = 0;
  let updated = 0;
  for (const raw of incoming) {
    const user = normalizeUser(raw);
    const match = findDuplicate(users, user);
    if (match) {
      const changed = match.password !== user.password || (user.alias && match.alias !== user.alias);
      match.password = user.password;
      if (user.alias) match.alias = user.alias;
      if (changed) updated++;
    } else {
      if (users.some((u) => u.id === user.id)) user.id = newId();
      users.push(user);
      added++;
    }
  }
  return { users, added, updated };
}

/**
 * Interpreta el contenido de un fichero exportado. Formatos admitidos:
 *  - Lista de usuarios (formato antiguo y exportación sin cifrar).
 *  - { format: "xlnetsUtils", users: [...] }
 *  - { format: "xlnetsUtils", encrypted: {...} }  → devuelve { encrypted } para pedir contraseña.
 */
export function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("invalid-json");
  }
  if (data && !Array.isArray(data) && data.format === EXPORT_FORMAT && data.encrypted) {
    return { encrypted: data.encrypted };
  }
  const list = Array.isArray(data) ? data : data?.format === EXPORT_FORMAT ? data.users : null;
  return { users: validateList(list) };
}

export function validateList(list) {
  if (!Array.isArray(list)) throw new Error("invalid-format");
  if (!list.every(isValidUser)) throw new Error("invalid-structure");
  return list.map(normalizeUser).filter((u) => u.username);
}

/** Exportación sin cifrar: lista simple, compatible con versiones anteriores de la extensión. */
export function toExportList(users) {
  return users.map(({ username, password, alias, env, favorite }) => ({
    username,
    password,
    alias,
    env,
    favorite,
  }));
}

/** Usuarios visibles: filtro de entorno ("all", "des", "pru") y texto; favoritos primero. */
export function visibleUsers(users, { env = "all", query = "" } = {}) {
  const q = query.trim().toLowerCase();
  const filtered = users.filter((u) => {
    if (env !== "all" && u.env && u.env !== env) return false;
    if (!q) return true;
    return u.username.toLowerCase().includes(q) || u.alias.toLowerCase().includes(q);
  });
  return [...filtered.filter((u) => u.favorite), ...filtered.filter((u) => !u.favorite)];
}

/**
 * Mueve un usuario a la posición de otro (arrastrar y soltar). Si se suelta sobre un
 * favorito pasa a ser favorito, y al revés, para que el orden visible sea el esperado.
 */
export function moveUser(users, fromId, toId) {
  const from = users.findIndex((u) => u.id === fromId);
  const to = users.findIndex((u) => u.id === toId);
  if (from < 0 || to < 0 || from === to) return users;
  const result = [...users];
  const [moved] = result.splice(from, 1);
  const target = result.findIndex((u) => u.id === toId);
  result.splice(from < to ? target + 1 : target, 0, { ...moved, favorite: users[to].favorite });
  return result;
}
