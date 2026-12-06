// Prueba la extensión real en Chromium con páginas de XLNetS simuladas.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const EXTENSION = fileURLToPath(new URL("../../xlnetsUtils", import.meta.url));
const DES = "https://xlnets.servicios.des.ejgv.euskalsarea.eus";
let loginCount = 0;
/** URL de login única por prueba, para que una pestaña olvidada no interfiera con otra prueba. */
const loginUrl = () => `${DES}/n38a/N38LoginEuskadi.jsp?n=${++loginCount}`;

const LOGIN_PAGE = `<!doctype html><title>login</title>
<form onsubmit="return false">
  <input id="idUsuario"><input id="idPassword" type="password">
  <button type="button" name="aceptar" onclick="window.submitted = {
    user: idUsuario.value, pass: idPassword.value, events: window.events }">Aceptar</button>
</form>
<script>window.events = []; addEventListener("input", (e) => events.push(e.target.id));</script>`;
const INFO_PAGE = `<!doctype html><title>info</title><button id="botizq" onclick="location.href='/ok'">Continuar</button>`;

let context;
let extensionId;
let userDataDir;

const READY = "#mainView:not([hidden]), #lockedView:not([hidden])";

async function openPopup() {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await page.locator(READY).waitFor();
  return page;
}

/** Recarga el popup y espera a que termine de pintarse (si no, las comprobaciones llegan antes). */
async function reloadPopup(page) {
  await page.reload();
  await page.locator(READY).waitFor();
}

/** El popup abierto como pestaña se vería a sí mismo como pestaña activa: le indicamos cuál usar. */
async function targetTab(popup, url) {
  await popup.evaluate(async (target) => {
    const [tab] = await chrome.tabs.query({ url: target });
    chrome.tabs.query = async () => [tab];
    window.close = () => (window.closed_ = true);
  }, url);
}

async function storage(page) {
  return page.evaluate(() => chrome.storage.local.get(null));
}

async function clearStorage(page) {
  await page.evaluate(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.session.clear();
    localStorage.clear();
  });
}

before(async () => {
  userDataDir = mkdtempSync(join(tmpdir(), "xlnetsutils-e2e-"));
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    acceptDownloads: true,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
  await context.route(`${DES}/**`, (route) => {
    const url = route.request().url();
    const body = url.includes("N38LoginInf.jsp") ? INFO_PAGE : url.includes("N38Login") ? LOGIN_PAGE : "ok";
    route.fulfill({ contentType: "text/html", body });
  });
  await context.route("https://example.org/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>otra</title>" }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  extensionId = new URL(worker.url()).host;
});

after(async () => {
  await context?.close();
  rmSync(userDataDir, { recursive: true, force: true });
});

describe("content script", () => {
  it("desactiva WIA en la página de login de DES", async () => {
    const url = loginUrl();
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(() => document.cookie.includes("gogoratuAukeraadfs-1=ukatu"));
    const cookies = await context.cookies(DES);
    const cookie = cookies.find((c) => c.name === "gogoratuAukeraadfs-1");
    assert.equal(cookie?.value, "ukatu");
    assert.equal(cookie?.domain.replace(/^\./, ""), "xlnets.servicios.des.ejgv.euskalsarea.eus");
    await page.close();
  });

  it("salta la página informativa", async () => {
    const page = await context.newPage();
    await page.goto(`${DES}/n38a/N38LoginInf.jsp`);
    await page.waitForURL(`${DES}/ok`);
    await page.close();
  });
});

describe("popup", () => {
  it("migra los usuarios del localStorage de la versión 3.0", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      localStorage.setItem("usuarios", JSON.stringify([{ username: "antiguo", password: "pw" }])),
    );
    await reloadPopup(popup);
    await popup.locator(".user .username", { hasText: "antiguo" }).waitFor();
    assert.match(await popup.locator("#message").textContent(), /1/);
    assert.equal(await popup.evaluate(() => localStorage.getItem("usuarios")), null);
    const data = await storage(popup);
    assert.equal(data.users[0].username, "antiguo");
    await popup.close();
  });

  it("añade (con Enter), evita duplicados, edita, busca, filtra y borra en dos pasos", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await reloadPopup(popup);
    await popup.locator("#emptyState").waitFor();

    await popup.click("#toggleUserForm");
    assert.equal(await popup.locator("#formPassword").getAttribute("type"), "password");
    await popup.fill("#formUsername", "ana");
    await popup.fill("#formPassword", "Secreta1");
    await popup.selectOption("#formEnv", "des");
    await popup.press("#formPassword", "Enter");
    await popup.locator(".user", { hasText: "ana" }).waitFor();

    await popup.fill("#formUsername", "ANA");
    await popup.fill("#formPassword", "otra");
    await popup.selectOption("#formEnv", "des");
    await popup.press("#formPassword", "Enter");
    assert.match(await popup.locator("#message").textContent(), /ANA/);
    assert.equal(await popup.locator(".user").count(), 1);

    await popup.fill("#formUsername", "luis");
    await popup.fill("#formPassword", "pw2");
    await popup.fill("#formAlias", "Administrador");
    await popup.selectOption("#formEnv", "pru");
    await popup.click("#userFormSubmit");
    await popup.locator(".user", { hasText: "luis" }).waitFor();

    // Editar
    await popup.locator(".user", { hasText: "luis" }).getByRole("button", { name: "Editar" }).click();
    assert.equal(await popup.inputValue("#formAlias"), "Administrador");
    await popup.fill("#formAlias", "Admin PRU");
    await popup.click("#userFormSubmit");
    await popup.locator(".alias", { hasText: "Admin PRU" }).waitFor();
    await popup.locator("#userFormPanel").waitFor({ state: "hidden" });

    // Buscar y filtrar
    await popup.fill("#search", "admin");
    assert.deepEqual(await popup.locator(".user .username").allTextContents(), ["luis"]);
    await popup.fill("#search", "");
    await popup.click('.segmented [data-env="des"]');
    assert.deepEqual(await popup.locator(".user .username").allTextContents(), ["ana"]);
    await popup.click('.segmented [data-env="all"]');

    // Favorito arriba
    await popup.locator(".user", { hasText: "luis" }).getByRole("button", { name: "Favorito" }).click();
    assert.deepEqual(await popup.locator(".user .username").allTextContents(), ["luis", "ana"]);

    // Borrado en dos pasos
    const del = popup.locator(".user", { hasText: "ana" }).locator(".danger");
    await del.click();
    assert.equal(await popup.locator(".user").count(), 2);
    await popup.locator(".user", { hasText: "ana" }).locator(".danger.confirming").click();
    assert.deepEqual(await popup.locator(".user .username").allTextContents(), ["luis"]);

    const data = await storage(popup);
    assert.deepEqual(
      data.users.map(({ username, env, alias, favorite }) => ({ username, env, alias, favorite })),
      [{ username: "luis", env: "pru", alias: "Admin PRU", favorite: true }],
    );
    await popup.close();
  });

  it("reordena con Alt + flechas", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: ["a", "b", "c"].map((u) => ({ id: u, username: u, password: u, alias: "", env: "", favorite: false })),
      }),
    );
    await reloadPopup(popup);
    await popup.locator('.user[data-id="c"]').focus();
    await popup.keyboard.press("Alt+ArrowUp");
    await popup.waitForFunction(() => document.querySelector(".user .username").parentElement);
    assert.deepEqual(await popup.locator(".user .username").allTextContents(), ["a", "c", "b"]);
    assert.deepEqual(
      (await storage(popup)).users.map((u) => u.username),
      ["a", "c", "b"],
    );
    await popup.close();
  });

  it("rellena el login de XLNetS (mayúsculas), lanza eventos y recuerda el último usuario", async () => {
    const url = loginUrl();
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [{ id: "u1", username: "ana", password: "Secreta1", alias: "", env: "des", favorite: false }],
      }),
    );
    await reloadPopup(popup);
    const login = await context.newPage();
    await login.goto(url);
    await targetTab(popup, url);
    await popup.locator(".user").getByRole("button", { name: "MAYÚS.", exact: true }).click();
    await login.waitForFunction(() => window.submitted);
    const submitted = await login.evaluate(() => window.submitted);
    assert.deepEqual(submitted, { user: "ANA", pass: "SECRETA1", events: ["idUsuario", "idPassword"] });
    assert.equal(await popup.evaluate(() => window.closed_), true);
    assert.deepEqual((await storage(popup)).lastUsed, { id: "u1", transform: "upper" });
    await login.close();
    await popup.close();
  });

  it("avisa si la pestaña no tiene el formulario de login", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [{ id: "u1", username: "ana", password: "x", alias: "", env: "", favorite: false }],
      }),
    );
    await reloadPopup(popup);
    const other = await context.newPage();
    await other.goto(`${DES}/otra`);
    await targetTab(popup, `${DES}/otra`);
    await popup.locator(".user").getByRole("button", { name: "Original", exact: true }).click();
    await popup.locator("#message.error").waitFor();
    assert.match(await popup.locator("#message").textContent(), /formulario/);
    assert.equal(await popup.evaluate(() => window.closed_), undefined);
    await other.close();
    await popup.close();
  });

  it("detecta el entorno de la pestaña y filtra por él", async () => {
    const url = loginUrl();
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [
          { id: "1", username: "des-user", password: "x", alias: "", env: "des", favorite: false },
          { id: "2", username: "pru-user", password: "x", alias: "", env: "pru", favorite: false },
          { id: "3", username: "comun", password: "x", alias: "", env: "", favorite: false },
        ],
      }),
    );
    const login = await context.newPage();
    await login.goto(url);
    await login.bringToFront();
    // Simula que el popup se abre sobre la pestaña de DES.
    await popup.addInitScript((url) => {
      const original = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async (q) => (q.active ? original({ url }) : original(q));
    }, url);
    await reloadPopup(popup);
    await popup.locator(".user").first().waitFor();
    assert.equal(await popup.locator("#envBadge").textContent(), "DES");
    assert.deepEqual(await popup.locator(".user .username").allTextContents(), ["des-user", "comun"]);
    await login.close();
    await popup.close();
  });

  it("exporta e importa (fusionar y reemplazar), también cifrado", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [{ id: "1", username: "ana", password: "Clave-Exportada-99", alias: "", env: "", favorite: false }],
      }),
    );
    await reloadPopup(popup);
    await popup.click("#toggleImportExport");

    const [plain] = await Promise.all([popup.waitForEvent("download"), popup.click("#exportBtn")]);
    const plainJson = JSON.parse(readFileSync(await plain.path(), "utf8"));
    assert.deepEqual(plainJson, [
      { username: "ana", password: "Clave-Exportada-99", alias: "", env: "", favorite: false },
    ]);

    await popup.check("#exportEncrypt");
    await popup.fill("#exportPassword", "fichero-secreto");
    const [enc] = await Promise.all([popup.waitForEvent("download"), popup.click("#exportBtn")]);
    const encText = readFileSync(await enc.path(), "utf8");
    assert.ok(!encText.includes("Clave-Exportada-99"));

    // Fusionar un fichero antiguo con un usuario nuevo y otro existente
    await popup.setInputFiles("#importFile", {
      name: "u.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify([
          { username: "ana", password: "nueva" },
          { username: "eva", password: "e" },
        ]),
      ),
    });
    await popup.click("#importMerge");
    await popup.locator(".user", { hasText: "eva" }).waitFor();
    assert.match(await popup.locator("#message").textContent(), /1.*1/);
    assert.deepEqual(
      (await storage(popup)).users.map((u) => [u.username, u.password]),
      [
        ["ana", "nueva"],
        ["eva", "e"],
      ],
    );

    // Reemplazar con el fichero cifrado
    await popup.setInputFiles("#importFile", {
      name: "c.json",
      mimeType: "application/json",
      buffer: Buffer.from(encText),
    });
    await popup.fill("#importPassword", "mala-contraseña");
    await popup.press("#importPassword", "Enter");
    await popup.locator("#message.error").waitFor();
    await popup.fill("#importPassword", "fichero-secreto");
    await popup.press("#importPassword", "Enter");
    await popup.click("#importReplace");
    await popup.waitForFunction(() => document.querySelectorAll(".user").length === 1);
    assert.deepEqual(
      (await storage(popup)).users.map((u) => [u.username, u.password]),
      [["ana", "Clave-Exportada-99"]],
    );

    // JSON no válido
    await popup.setInputFiles("#importFile", {
      name: "x.json",
      mimeType: "application/json",
      buffer: Buffer.from("{"),
    });
    await popup.locator("#message.error").waitFor();
    await popup.close();
  });

  it("cifra con contraseña maestra, bloquea, desbloquea y quita el cifrado", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [{ id: "1", username: "ana", password: "MuySecreta", alias: "", env: "", favorite: false }],
      }),
    );
    await reloadPopup(popup);
    await popup.click("#toggleSecurity");
    await popup.fill("#masterPassword", "corta");
    await popup.fill("#masterPasswordRepeat", "corta");
    await popup.locator("#masterPassword").evaluate((el) => el.removeAttribute("minlength"));
    await popup.locator("#masterPasswordRepeat").evaluate((el) => el.removeAttribute("minlength"));
    await popup.click("#masterSubmit");
    await popup.locator("#message.error").waitFor();

    await popup.fill("#masterPassword", "maestra-123");
    await popup.fill("#masterPasswordRepeat", "maestra-123");
    await popup.click("#masterSubmit");
    await popup.locator("#disableForm:not([hidden])").waitFor();
    let data = await storage(popup);
    assert.equal(data.users, undefined);
    assert.ok(data.vault?.data);
    assert.ok(!JSON.stringify(data).includes("MuySecreta"));

    // Sigue desbloqueado en la sesión: se pueden añadir usuarios (se guardan cifrados)
    await reloadPopup(popup);
    await popup.locator(".user", { hasText: "ana" }).waitFor();
    await popup.click("#toggleUserForm");
    await popup.fill("#formUsername", "eva");
    await popup.fill("#formPassword", "OtraSecreta");
    await popup.press("#formPassword", "Enter");
    await popup.locator(".user", { hasText: "eva" }).waitFor();
    assert.ok(!JSON.stringify(await storage(popup)).includes("OtraSecreta"));

    // Bloquear y desbloquear
    await popup.click("#lockBtn");
    await popup.locator("#lockedView:not([hidden])").waitFor();
    await reloadPopup(popup);
    await popup.locator("#lockedView:not([hidden])").waitFor();
    await popup.fill("#unlockPassword", "incorrecta");
    await popup.press("#unlockPassword", "Enter");
    await popup.locator("#message.error").waitFor();
    await popup.fill("#unlockPassword", "maestra-123");
    await popup.press("#unlockPassword", "Enter");
    await popup.locator(".user", { hasText: "eva" }).waitFor();

    // Quitar cifrado
    await popup.click("#toggleSecurity");
    await popup.fill("#disablePassword", "maestra-123");
    await popup.press("#disablePassword", "Enter");
    await popup.locator("#disableForm[hidden]").waitFor({ state: "attached" });
    data = await storage(popup);
    assert.equal(data.vault, undefined);
    assert.deepEqual(
      data.users.map((u) => u.username),
      ["ana", "eva"],
    );
    await popup.close();
  });

  it("si se olvida la contraseña maestra, permite borrarlo todo", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.click("#toggleSecurity");
    await popup.fill("#masterPassword", "maestra-123");
    await popup.fill("#masterPasswordRepeat", "maestra-123");
    await popup.click("#masterSubmit");
    await popup.locator("#disableForm:not([hidden])").waitFor();
    await popup.evaluate(() => chrome.storage.session.clear());
    await reloadPopup(popup);
    await popup.locator("#lockedView summary").click();
    await popup.click("#resetBtn");
    await popup.click("#resetBtn");
    await popup.locator("#mainView:not([hidden])").waitFor();
    assert.deepEqual(await storage(popup), {});
    await popup.close();
  });
});

describe("compatibilidad con Firefox", () => {
  it("el manifest compartido carga en Chromium (service worker incluido)", async () => {
    const popup = await openPopup();
    const manifest = await popup.evaluate(() => chrome.runtime.getManifest());
    assert.equal(manifest.background.service_worker, "background.js");
    assert.equal(manifest.browser_specific_settings.gecko.id, "xlnetsutils@jalvarez1983.github.io");
    assert.ok(context.serviceWorkers().some((w) => w.url().endsWith("/background.js")));
    await popup.close();
  });

  it("Importar / Exportar se puede abrir en una pestaña (lo que usa Firefox)", async () => {
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [{ id: "1", username: "ana", password: "x", alias: "", env: "", favorite: false }],
      }),
    );
    const tab = await context.newPage();
    await tab.goto(`chrome-extension://${extensionId}/popup.html?view=tab#importExport`);
    await tab.locator("#importExportPanel:not([hidden])").waitFor();
    assert.equal(await tab.locator("body.in-tab").count(), 1);
    assert.equal(await tab.locator(".btn-login").first().isVisible(), false, "sin botones de login en la pestaña");
    await tab.setInputFiles("#importFile", {
      name: "u.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify([{ username: "eva", password: "e" }])),
    });
    await tab.click("#importMerge");
    await tab.locator(".user", { hasText: "eva" }).waitFor();
    await tab.close();
    await popup.close();
  });

  it("no muestra el aviso de permisos cuando están concedidos", async () => {
    const popup = await openPopup();
    await popup.waitForFunction(async () =>
      chrome.permissions.contains({ origins: chrome.runtime.getManifest().host_permissions }),
    );
    await popup.waitForTimeout(100);
    assert.equal(await popup.locator("#permissionNotice").isVisible(), false);
    await popup.close();
  });
});

describe("atajo de teclado", () => {
  it("está registrado con Alt+Shift+L", async () => {
    const popup = await openPopup();
    const commands = await popup.evaluate(() => chrome.commands.getAll());
    assert.equal(commands.find((c) => c.name === "login-last-user")?.shortcut, "Alt+Shift+L");
    assert.match(await popup.locator("#shortcutHint").textContent(), /Alt\+Shift\+L/);
    await popup.close();
  });

  // Chromium headless no entrega los atajos de extensión: se llama a la misma función que el service worker.
  async function runShortcut(popup, url) {
    return popup.evaluate(async (target) => {
      const [tab] = await chrome.tabs.query({ url: target });
      const { loginLastUser } = await import("./lib/shortcut.js");
      await loginLastUser(tab);
      return chrome.action.getBadgeText({ tabId: tab.id });
    }, url);
  }

  it("inicia sesión con el último usuario y su transformación", async () => {
    const url = loginUrl();
    const popup = await openPopup();
    await clearStorage(popup);
    await popup.evaluate(() =>
      chrome.storage.local.set({
        users: [{ id: "u1", username: "Ana", password: "PW", alias: "", env: "", favorite: false }],
        lastUsed: { id: "u1", transform: "lower" },
      }),
    );
    const login = await context.newPage();
    await login.goto(url);
    assert.equal(await runShortcut(popup, url), "");
    assert.deepEqual((await login.evaluate(() => window.submitted)).user, "ana");
    assert.deepEqual((await login.evaluate(() => window.submitted)).pass, "pw");
    await login.close();
    await popup.close();
  });

  it("marca el icono si no hay último usuario o la lista está bloqueada", async () => {
    const url = loginUrl();
    const popup = await openPopup();
    await clearStorage(popup);
    const login = await context.newPage();
    await login.goto(url);
    assert.equal(await runShortcut(popup, url), "!");

    await popup.evaluate(() => chrome.storage.local.set({ vault: { salt: "AAAA", iv: "AAAA", data: "AAAA" } }));
    assert.equal(await runShortcut(popup, url), "!");
    assert.equal(await login.evaluate(() => window.submitted), undefined);
    await login.close();
    await popup.close();
  });
});
