// API de extensiones: `browser` en Firefox y `chrome` en Chrome y Edge.
// Las dos devuelven promesas en Manifest V3, pero en Firefox solo `browser` lo garantiza.
export const api = globalThis.browser ?? globalThis.chrome;

/** true en Firefox (solo Firefox tiene runtime.getBrowserInfo). */
export const isFirefox = typeof api.runtime.getBrowserInfo === "function";
