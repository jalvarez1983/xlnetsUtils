// Service worker: atajo de teclado para iniciar sesión con el último usuario usado.
// Los ajustes automáticos de la página de login están en content.js.

import { api } from "./lib/browser.js";
import { loginLastUser } from "./lib/shortcut.js";

api.commands.onCommand.addListener((command, tab) => {
  if (command === "login-last-user") loginLastUser(tab);
});
