import { api, isFirefox } from "./lib/browser.js";
import { decryptWithPassword, encryptWithPassword } from "./lib/crypto.js";
import { detectEnv } from "./lib/env.js";
import { t, localizePage } from "./lib/i18n.js";
import { applyTransform, loginInTab } from "./lib/inject.js";
import * as store from "./lib/storage.js";
import {
  EXPORT_FORMAT,
  SCHEMA,
  findDuplicate,
  mergeUsers,
  moveUser,
  normalizeUser,
  parseImport,
  toExportList,
  validateList,
  visibleUsers,
} from "./lib/users.js";

const MIN_PASSWORD = 8;
const $ = (id) => document.getElementById(id);

// El popup también se puede abrir en una pestaña (popup.html?view=tab). En Firefox, Importar /
// Exportar se abre así porque el selector de ficheros cierra el popup y se perdería la importación.
const IN_TAB = new URLSearchParams(location.search).get("view") === "tab";
const HOST_ORIGINS = api.runtime.getManifest().host_permissions ?? [];

const state = {
  users: [],
  encrypted: false,
  locked: false,
  tabEnv: null,
  envFilter: "all",
  query: "",
  editingId: null,
  pendingDelete: null,
  pendingImport: null,
  dragId: null,
};

/* ---------- Utilidades de interfaz ---------- */

let messageTimer;
function showMessage(text, type = "info") {
  const el = $("message");
  el.textContent = text;
  el.className = `message ${type}`;
  el.hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => (el.hidden = true), type === "error" ? 6000 : 3500);
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("aria-") || key.startsWith("data-") || key === "role") node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children);
  return node;
}

const PANELS = {
  toggleUserForm: "userFormPanel",
  toggleImportExport: "importExportPanel",
  toggleSecurity: "securityPanel",
};

function openPanel(buttonId, open) {
  for (const [btn, panel] of Object.entries(PANELS)) {
    const show = btn === buttonId ? open : false;
    $(panel).hidden = !show;
    $(btn).setAttribute("aria-expanded", String(show));
  }
}

function togglePanel(buttonId) {
  const isOpen = !$(PANELS[buttonId]).hidden;
  if (buttonId === "toggleUserForm") {
    if (isOpen && state.editingId === null) return closeUserForm();
    return openUserForm(null);
  }
  if (buttonId === "toggleImportExport" && isFirefox && !IN_TAB && !isOpen) {
    api.tabs.create({ url: api.runtime.getURL("popup.html?view=tab#importExport") });
    window.close();
    return;
  }
  openPanel(buttonId, !isOpen);
  if (buttonId === "toggleImportExport") resetImport();
  if (buttonId === "toggleSecurity") renderSecurity();
}

/* ---------- Carga y guardado ---------- */

async function reload() {
  Object.assign(state, await store.loadState());
  render();
}

async function persist(successMessage) {
  const saved = await store.saveUsers(state.users);
  if (!saved) {
    showMessage(t("errLocked"), "error");
    await reload();
    return false;
  }
  render();
  if (successMessage) showMessage(successMessage);
  return true;
}

/* ---------- Render ---------- */

function render() {
  $("lockedView").hidden = !state.locked;
  $("mainView").hidden = state.locked;
  $("lockBtn").hidden = !state.encrypted || state.locked;
  if (state.locked) {
    $("unlockPassword").focus();
    return;
  }
  renderFilter();
  renderList();
}

function renderEnvBadge() {
  const badge = $("envBadge");
  if (!state.tabEnv) return;
  badge.hidden = false;
  badge.textContent = state.tabEnv.toUpperCase();
  badge.classList.add(`env-${state.tabEnv}`);
  badge.title = t("envBadgeTitle");
}

function renderFilter() {
  for (const button of document.querySelectorAll(".segmented button")) {
    button.setAttribute("aria-checked", String(button.dataset.env === state.envFilter));
  }
}

function renderList() {
  const list = $("userList");
  const shown = visibleUsers(state.users, { env: state.envFilter, query: state.query });
  list.replaceChildren(...shown.map(renderUser));

  const empty = $("emptyState");
  empty.hidden = shown.length > 0;
  empty.textContent = state.users.length === 0 ? t("emptyNoUsers") : t("emptyNoMatch");
}

function renderUser(user) {
  const li = el("li", { className: "user", draggable: true, tabIndex: 0, "data-id": user.id });
  li.title = t("dragHint");

  const grip = el("span", { className: "grip" }, icon("grip"));

  const star = el(
    "button",
    {
      type: "button",
      className: "icon-btn star",
      title: t("favorite"),
      "aria-label": t("favorite"),
      "aria-pressed": String(user.favorite),
    },
    icon("star"),
  );
  star.addEventListener("click", () => toggleFavorite(user.id));

  const nameRow = el(
    "span",
    { className: "user-name-row" },
    el("span", { className: "username", textContent: user.username, title: user.username }),
  );
  if (user.env) {
    nameRow.append(el("span", { className: `env-tag env-${user.env}`, textContent: user.env.toUpperCase() }));
  }
  const main = el("div", { className: "user-main" }, nameRow);
  if (user.alias) main.append(el("span", { className: "alias", textContent: user.alias, title: user.alias }));

  const actions = el("div", { className: "actions" });
  for (const [transform, labelKey] of [
    ["original", "transformOriginal"],
    ["upper", "transformUpper"],
    ["lower", "transformLower"],
  ]) {
    const button = el("button", {
      type: "button",
      className: "btn btn-login",
      textContent: t(labelKey),
      title: t("loginAs", [user.username, t(`${labelKey}Full`)]),
    });
    button.addEventListener("click", () => login(user, transform));
    actions.append(button);
  }

  const edit = el(
    "button",
    { type: "button", className: "icon-btn", title: t("edit"), "aria-label": t("edit") },
    icon("edit"),
  );
  edit.addEventListener("click", () => openUserForm(user.id));

  const confirming = state.pendingDelete === user.id;
  const del = el(
    "button",
    {
      type: "button",
      className: `icon-btn danger${confirming ? " confirming" : ""}`,
      title: t("delete"),
      "aria-label": confirming ? t("confirmDelete", [user.username]) : t("delete"),
    },
    confirming ? t("confirmDeleteShort") : icon("trash"),
  );
  del.addEventListener("click", () => requestDelete(user.id));
  actions.append(edit, del);

  li.append(grip, star, main, actions);
  bindDrag(li, user.id);
  return li;
}

/* ---------- Acciones sobre usuarios ---------- */

async function login(user, transform) {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return showMessage(t("errNoAccess"), "error");
  const result = await loginInTab(
    tab.id,
    applyTransform(transform, user.username),
    applyTransform(transform, user.password),
  );
  if (!result.ok) {
    return showMessage(t(result.reason === "no-form" ? "errNoForm" : "errNoAccess"), "error");
  }
  await store.setLastUsed({ id: user.id, transform });
  window.close();
}

async function toggleFavorite(id) {
  state.users = state.users.map((u) => (u.id === id ? { ...u, favorite: !u.favorite } : u));
  await persist();
}

let deleteTimer;
async function requestDelete(id) {
  clearTimeout(deleteTimer);
  if (state.pendingDelete !== id) {
    state.pendingDelete = id;
    renderList();
    document.querySelector(`[data-id="${CSS.escape(id)}"] .danger`)?.focus();
    deleteTimer = setTimeout(() => {
      state.pendingDelete = null;
      renderList();
    }, 4000);
    return;
  }
  state.pendingDelete = null;
  const removed = state.users.find((u) => u.id === id);
  state.users = state.users.filter((u) => u.id !== id);
  if (state.editingId === id) closeUserForm();
  await persist(t("msgDeleted", [removed?.username ?? ""]));
}

/* ---------- Arrastrar y soltar / teclado ---------- */

function bindDrag(li, id) {
  li.addEventListener("dragstart", (event) => {
    state.dragId = id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
    li.classList.add("dragging");
  });
  li.addEventListener("dragend", () => {
    state.dragId = null;
    li.classList.remove("dragging");
  });
  li.addEventListener("dragover", (event) => {
    if (!state.dragId || state.dragId === id) return;
    event.preventDefault();
    li.classList.add("drop-target");
  });
  li.addEventListener("dragleave", () => li.classList.remove("drop-target"));
  li.addEventListener("drop", async (event) => {
    event.preventDefault();
    li.classList.remove("drop-target");
    if (!state.dragId || state.dragId === id) return;
    state.users = moveUser(state.users, state.dragId, id);
    state.dragId = null;
    await persist();
  });
  // Alt + flecha arriba/abajo para reordenar sin ratón.
  li.addEventListener("keydown", async (event) => {
    if (event.target !== li || !event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const shown = visibleUsers(state.users, { env: state.envFilter, query: state.query });
    const index = shown.findIndex((u) => u.id === id);
    const neighbour = shown[index + (event.key === "ArrowUp" ? -1 : 1)];
    if (!neighbour) return;
    state.users = moveUser(state.users, id, neighbour.id);
    await persist();
    document.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus();
  });
}

/* ---------- Formulario añadir / editar ---------- */

function openUserForm(id) {
  state.editingId = id;
  const user = id ? state.users.find((u) => u.id === id) : null;
  $("userFormTitle").textContent = t(user ? "editUser" : "addUser");
  $("userFormSubmit").textContent = t(user ? "save" : "add");
  $("formUsername").value = user?.username ?? "";
  $("formPassword").value = user?.password ?? "";
  $("formAlias").value = user?.alias ?? "";
  $("formEnv").value = user ? user.env : (state.tabEnv ?? "");
  setPasswordVisible(false);
  openPanel("toggleUserForm", true);
  $("formUsername").focus();
}

function closeUserForm() {
  state.editingId = null;
  $("userFormPanel").reset();
  openPanel("toggleUserForm", false);
}

function setPasswordVisible(visible) {
  $("formPassword").type = visible ? "text" : "password";
  const toggle = $("togglePassword");
  toggle.setAttribute("aria-pressed", String(visible));
  toggle.title = t(visible ? "hidePassword" : "showPassword");
  toggle.setAttribute("aria-label", toggle.title);
}

async function submitUserForm(event) {
  event.preventDefault();
  const data = {
    username: $("formUsername").value.trim(),
    password: $("formPassword").value.trim(),
    alias: $("formAlias").value,
    env: $("formEnv").value,
  };
  if (!data.username || !data.password) return showMessage(t("errRequired"), "error");
  if (findDuplicate(state.users, data, state.editingId)) {
    return showMessage(t("errDuplicate", [data.username]), "error");
  }
  if (state.editingId) {
    state.users = state.users.map((u) => (u.id === state.editingId ? normalizeUser({ ...u, ...data }) : u));
  } else {
    state.users = [...state.users, normalizeUser(data)];
  }
  const wasEditing = Boolean(state.editingId);
  if (await persist(t(wasEditing ? "msgUpdated" : "msgAdded", [data.username]))) {
    if (wasEditing) {
      closeUserForm();
    } else {
      // Deja el formulario abierto para añadir varios seguidos.
      $("userFormPanel").reset();
      $("formEnv").value = state.tabEnv ?? "";
      $("formUsername").focus();
    }
  }
}

/* ---------- Importar / exportar ---------- */

function download(filename, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = el("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportUsers() {
  const list = toExportList(state.users);
  if (!$("exportEncrypt").checked) {
    download("xlnetsUtils-usuarios.json", list);
    return showMessage(t("msgExported", [String(list.length)]));
  }
  const password = $("exportPassword").value;
  if (password.length < MIN_PASSWORD) return showMessage(t("errPasswordShort", [String(MIN_PASSWORD)]), "error");
  const encrypted = await encryptWithPassword(password, { users: list });
  download("xlnetsUtils-usuarios-cifrado.json", { format: EXPORT_FORMAT, schema: SCHEMA, encrypted });
  $("exportPassword").value = "";
  showMessage(t("msgExported", [String(list.length)]));
}

function resetImport() {
  state.pendingImport = null;
  $("importFile").value = "";
  $("importPassword").value = "";
  $("importPasswordForm").hidden = true;
  $("importChoice").hidden = true;
}

const IMPORT_ERRORS = {
  "invalid-json": "errInvalidJson",
  "invalid-format": "errInvalidFormat",
  "invalid-structure": "errInvalidStructure",
};

function importError(error) {
  resetImport();
  showMessage(t("errImport", [t(IMPORT_ERRORS[error.message] ?? "errInvalidFormat")]), "error");
}

async function readImportFile() {
  const file = $("importFile").files[0];
  if (!file) return;
  try {
    const parsed = parseImport(await file.text());
    if (parsed.encrypted) {
      state.pendingImport = { encrypted: parsed.encrypted };
      $("importPasswordForm").hidden = false;
      $("importPassword").focus();
    } else {
      offerImport(parsed.users);
    }
  } catch (error) {
    importError(error);
  }
}

async function decryptImport(event) {
  event.preventDefault();
  try {
    const data = await decryptWithPassword($("importPassword").value, state.pendingImport.encrypted);
    $("importPasswordForm").hidden = true;
    offerImport(validateList(data.users));
  } catch (error) {
    if (IMPORT_ERRORS[error.message]) return importError(error);
    showMessage(t("errWrongPassword"), "error");
  }
}

function offerImport(users) {
  if (state.users.length === 0) return applyImport(users, "replace");
  state.pendingImport = { users };
  $("importSummary").textContent = t("msgImportSummary", [String(users.length), String(state.users.length)]);
  $("importChoice").hidden = false;
  $("importMerge").focus();
}

async function applyImport(users, mode) {
  if (mode === "merge") {
    const result = mergeUsers(state.users, users);
    state.users = result.users;
    resetImport();
    await persist(t("msgImported", [String(result.added), String(result.updated)]));
  } else {
    state.users = users;
    resetImport();
    await persist(t("msgReplaced", [String(users.length)]));
  }
}

/* ---------- Seguridad (contraseña maestra) ---------- */

function renderSecurity() {
  $("securityStatus").textContent = t(state.encrypted ? "securityOn" : "securityOff");
  $("masterSubmit").textContent = t(state.encrypted ? "changeMasterPassword" : "enableEncryption");
  $("disableForm").hidden = !state.encrypted;
  $("masterForm").reset();
  $("disableForm").reset();
}

async function submitMaster(event) {
  event.preventDefault();
  const password = $("masterPassword").value;
  if (password.length < MIN_PASSWORD) return showMessage(t("errPasswordShort", [String(MIN_PASSWORD)]), "error");
  if (password !== $("masterPasswordRepeat").value) return showMessage(t("errPasswordMismatch"), "error");
  const wasEncrypted = state.encrypted;
  await store.enableEncryption(password, state.users);
  state.encrypted = true;
  renderSecurity();
  render();
  showMessage(t(wasEncrypted ? "msgPasswordChanged" : "msgEncryptionOn"));
}

async function submitDisable(event) {
  event.preventDefault();
  try {
    state.users = await store.disableEncryption($("disablePassword").value);
  } catch {
    return showMessage(t("errWrongPassword"), "error");
  }
  state.encrypted = false;
  renderSecurity();
  render();
  showMessage(t("msgEncryptionOff"));
}

async function submitUnlock(event) {
  event.preventDefault();
  try {
    state.users = await store.unlock($("unlockPassword").value);
  } catch {
    $("unlockPassword").select();
    return showMessage(t("errWrongPassword"), "error");
  }
  $("unlockForm").reset();
  state.locked = false;
  render();
  $("search").focus();
  openInitialPanel();
}

async function lockNow() {
  await store.lock();
  openPanel(null, false);
  await reload();
  showMessage(t("msgLocked"));
}

let resetArmed = false;
async function resetAll() {
  if (!resetArmed) {
    resetArmed = true;
    $("resetBtn").textContent = t("resetConfirm");
    return;
  }
  await store.resetAll();
  resetArmed = false;
  $("resetBtn").textContent = t("resetAll");
  await reload();
  showMessage(t("msgReset"));
}

/* ---------- Permisos de los dominios de XLNetS ---------- */

// Firefox permite retirar el acceso a los dominios; sin él no se desactiva WIA ni funciona el atajo.
async function checkHostPermissions() {
  if (HOST_ORIGINS.length === 0) return;
  $("permissionNotice").hidden = await api.permissions.contains({ origins: HOST_ORIGINS });
}

function requestHostPermissions() {
  // Sin await antes: Firefox solo acepta la petición dentro del clic del usuario.
  api.permissions.request({ origins: HOST_ORIGINS }).then((granted) => {
    $("permissionNotice").hidden = granted;
    if (granted) showMessage(t("msgPermissionGranted"));
  });
}

/** En la pestaña de Importar / Exportar (Firefox), abre ese panel directamente. */
function openInitialPanel() {
  if (location.hash === "#importExport" && !state.locked) openPanel("toggleImportExport", true);
}

/* ---------- Atajo de teclado ---------- */

async function renderShortcutHint() {
  const commands = await api.commands.getAll();
  const shortcut = commands.find((c) => c.name === "login-last-user")?.shortcut;
  $("shortcutHint").textContent = shortcut
    ? t("shortcutHint", [shortcut])
    : t(isFirefox ? "shortcutUnsetFirefox" : "shortcutUnset");
}

/* ---------- Inicio ---------- */

function bindEvents() {
  for (const id of Object.keys(PANELS)) $(id).addEventListener("click", () => togglePanel(id));

  $("search").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderList();
  });
  for (const button of document.querySelectorAll(".segmented button")) {
    button.addEventListener("click", () => {
      state.envFilter = button.dataset.env;
      renderFilter();
      renderList();
    });
  }

  $("userFormPanel").addEventListener("submit", submitUserForm);
  $("userFormCancel").addEventListener("click", closeUserForm);
  $("togglePassword").addEventListener("click", () => setPasswordVisible($("formPassword").type === "password"));

  $("exportEncrypt").addEventListener("change", (event) => {
    $("exportPasswordField").hidden = !event.target.checked;
  });
  $("exportBtn").addEventListener("click", exportUsers);
  $("importBtn").addEventListener("click", () => {
    resetImport();
    $("importFile").click();
  });
  $("importFile").addEventListener("change", readImportFile);
  $("importPasswordForm").addEventListener("submit", decryptImport);
  $("importMerge").addEventListener("click", () => applyImport(state.pendingImport.users, "merge"));
  $("importReplace").addEventListener("click", () => applyImport(state.pendingImport.users, "replace"));
  $("importCancel").addEventListener("click", resetImport);

  $("masterForm").addEventListener("submit", submitMaster);
  $("disableForm").addEventListener("submit", submitDisable);
  $("unlockForm").addEventListener("submit", submitUnlock);
  $("lockBtn").addEventListener("click", lockNow);
  $("resetBtn").addEventListener("click", resetAll);
  $("grantPermission").addEventListener("click", requestHostPermissions);

  document.addEventListener("keydown", (event) => {
    // "/" o Ctrl+F llevan al buscador.
    const typing = ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if ((event.key === "/" && !typing) || ((event.ctrlKey || event.metaKey) && event.key === "f")) {
      if (!$("mainView").hidden) {
        event.preventDefault();
        $("search").focus();
      }
    }
  });
}

async function init() {
  localizePage();
  bindEvents();
  document.body.classList.toggle("in-tab", IN_TAB);

  if (!IN_TAB) {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    state.tabEnv = detectEnv(tab?.url);
    state.envFilter = state.tabEnv ?? "all";
    renderEnvBadge();
  }

  const migrated = await store.migrateLegacy(localStorage);
  await reload();
  if (migrated > 0) showMessage(t("msgMigrated", [String(migrated)]));
  if (!state.locked) $("search").focus();
  openInitialPanel();
  checkHostPermissions();
  renderShortcutHint();
}

init();
