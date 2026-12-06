import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decryptJSON,
  decryptWithPassword,
  deriveKey,
  encryptJSON,
  encryptWithPassword,
  exportRawKey,
  importRawKey,
  randomBytes,
} from "../../xlnetsUtils/lib/crypto.js";

describe("crypto", () => {
  it("cifra y descifra con contraseña", async () => {
    const blob = await encryptWithPassword("contraseña-segura", { users: [{ username: "ñ" }] });
    assert.equal(blob.kdf, "PBKDF2-SHA256");
    assert.ok(!JSON.stringify(blob).includes("username"));
    assert.deepEqual(await decryptWithPassword("contraseña-segura", blob), { users: [{ username: "ñ" }] });
  });

  it("falla con una contraseña incorrecta", async () => {
    const blob = await encryptWithPassword("buena-contraseña", { a: 1 });
    await assert.rejects(decryptWithPassword("mala-contraseña", blob));
  });

  it("la clave exportada a la sesión sigue sirviendo", async () => {
    const key = await deriveKey("abcdefgh", randomBytes(16), 1000);
    const encrypted = await encryptJSON(key, { ok: true });
    const restored = await importRawKey(await exportRawKey(key));
    assert.deepEqual(await decryptJSON(restored, encrypted), { ok: true });
  });

  it("usa un IV distinto en cada cifrado", async () => {
    const key = await deriveKey("abcdefgh", randomBytes(16), 1000);
    const a = await encryptJSON(key, 1);
    const b = await encryptJSON(key, 1);
    assert.notEqual(a.iv, b.iv);
  });
});
