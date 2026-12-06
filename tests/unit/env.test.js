import assert from "node:assert/strict";
import { it } from "node:test";
import { detectEnv } from "../../xlnetsUtils/lib/env.js";

it("detecta el entorno a partir de la URL", () => {
  assert.equal(detectEnv("https://xlnets.servicios.des.ejgv.euskalsarea.eus/n38a/N38LoginEuskadi.jsp"), "des");
  assert.equal(detectEnv("https://xlnets.servicios.pru.ejgv.euskalsarea.eus/"), "pru");
  assert.equal(detectEnv("https://www.euskadi.eus/"), null);
  assert.equal(detectEnv("chrome://extensions/"), null);
  assert.equal(detectEnv(undefined), null);
  assert.equal(detectEnv("no es una url"), null);
});
