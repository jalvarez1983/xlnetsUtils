// Detecta el entorno de XLNetS (desarrollo o pruebas) a partir de la URL de la pestaña.
export function detectEnv(url) {
  if (!url) return null;
  let hostname;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return null;
  }
  if (hostname.includes(".des.")) return "des";
  if (hostname.includes(".pru.")) return "pru";
  return null;
}
