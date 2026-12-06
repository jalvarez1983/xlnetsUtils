// Atajo de teclado: inicia sesión en la pestaña activa con el último usuario usado.

import { applyTransform, loginInTab } from "./inject.js";
import { getLastUsed, loadState } from "./storage.js";

const BADGE_MS = 4000;

async function flag(tabId, messageKey) {
  const title = chrome.i18n.getMessage(messageKey);
  await chrome.action.setBadgeBackgroundColor({ color: "#cc3f3f", tabId });
  await chrome.action.setBadgeText({ text: "!", tabId });
  await chrome.action.setTitle({ title, tabId });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: "", tabId }).catch(() => {});
    chrome.action.setTitle({ title: chrome.i18n.getMessage("extName"), tabId }).catch(() => {});
  }, BADGE_MS);
}

async function openPopup() {
  try {
    await chrome.action.openPopup();
  } catch {
    // openPopup no está disponible en todas las versiones; el aviso en el icono basta.
  }
}

export async function loginLastUser(tab) {
  const target = tab?.id ? tab : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (!target?.id) return;

  const state = await loadState();
  if (state.locked) {
    await flag(target.id, "badgeLocked");
    await openPopup();
    return;
  }
  const last = await getLastUsed();
  const user = last && state.users.find((u) => u.id === last.id);
  if (!user) {
    await flag(target.id, "badgeNoLastUser");
    await openPopup();
    return;
  }
  const result = await loginInTab(
    target.id,
    applyTransform(last.transform, user.username),
    applyTransform(last.transform, user.password),
  );
  if (!result.ok) await flag(target.id, result.reason === "no-form" ? "errNoForm" : "errNoAccess");
}
