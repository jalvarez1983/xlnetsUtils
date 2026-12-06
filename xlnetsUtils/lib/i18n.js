// Textos traducidos (castellano y euskera) desde _locales/<idioma>/messages.json.

import { api } from "./browser.js";

export function t(key, substitutions) {
  return api.i18n.getMessage(key, substitutions) || key;
}

/**
 * Traduce los elementos marcados en el HTML:
 * data-i18n (texto), data-i18n-placeholder, data-i18n-title y data-i18n-aria-label.
 */
export function localizePage(root = document) {
  document.documentElement.lang = api.i18n.getUILanguage().split("-")[0];
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-placeholder]")) {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  }
  for (const el of root.querySelectorAll("[data-i18n-title]")) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll("[data-i18n-aria-label]")) {
    el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel));
  }
}
