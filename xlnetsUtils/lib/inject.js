// Inyección de usuario y contraseña en el formulario de login de XLNetS.

import { api } from "./browser.js";

export const TRANSFORMS = {
  original: (s) => s,
  upper: (s) => s.toUpperCase(),
  lower: (s) => s.toLowerCase(),
};

export function applyTransform(transform, value) {
  return (TRANSFORMS[transform] ?? TRANSFORMS.original)(value);
}

/**
 * Se ejecuta dentro de la página (api.scripting.executeScript), así que debe
 * ser autocontenida: no puede usar nada de fuera de la función.
 */
export function fillLoginForm(username, password) {
  const userInput = document.getElementById("idUsuario");
  const passInput = document.getElementById("idPassword");
  if (!userInput || !passInput) return { ok: false, reason: "no-form" };

  const setValue = (input, value) => {
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  setValue(userInput, username);
  setValue(passInput, password);

  const submit = document.getElementsByName("aceptar")[0];
  if (submit) {
    submit.click();
  } else if (passInput.form) {
    passInput.form.requestSubmit();
  }
  return { ok: true };
}

/** Rellena el login en la pestaña indicada. Nunca lanza: devuelve { ok, reason }. */
export async function loginInTab(tabId, username, password) {
  try {
    const [injection] = await api.scripting.executeScript({
      target: { tabId },
      func: fillLoginForm,
      args: [username, password],
    });
    return injection?.result ?? { ok: false, reason: "no-result" };
  } catch (error) {
    return { ok: false, reason: "no-access", detail: String(error?.message ?? error) };
  }
}
