// Se ejecuta solo en páginas de *.euskalsarea.eus y *.euskadi.eus (ver manifest.json).
(() => {
  const LOGIN_PAGE = "N38LoginEuskadi.jsp";
  const LOGIN_INFO_PAGE = "N38LoginInf.jsp";
  const { hostname, href } = location;

  // Desactiva la autenticación WIA (Windows) en los entornos de desarrollo y pruebas.
  if (href.includes(LOGIN_PAGE)) {
    if (hostname.includes(".des.") || hostname.includes(".pru.")) {
      // Mismo dominio que antes (xlnets.servicios.<des|pru>.…), pero calculado a partir
      // de la página en lugar de estar escrito a mano.
      const match = hostname.match(/xlnets\.servicios\.(des|pru)\..+$/);
      const domain = match ? match[0] : hostname;
      document.cookie = `gogoratuAukeraadfs-1=ukatu; path=/; domain=${domain}`;
    }
    return;
  }

  // Salta la página informativa de XLNetS pulsando "Continuar".
  if (href.includes(LOGIN_INFO_PAGE)) {
    const clickContinue = () => {
      const button = document.getElementById("botizq");
      if (button) button.click();
      return Boolean(button);
    };
    if (!clickContinue()) {
      window.addEventListener("load", clickContinue, { once: true });
    }
  }
})();
