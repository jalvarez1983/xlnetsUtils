import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findDuplicate,
  mergeUsers,
  moveUser,
  normalizeUser,
  parseImport,
  toExportList,
  visibleUsers,
} from "../../xlnetsUtils/lib/users.js";

const u = (username, extra = {}) => normalizeUser({ username, password: `${username}-pw`, ...extra });

describe("normalizeUser", () => {
  it("rellena id, alias, entorno y favorito", () => {
    const user = normalizeUser({ username: "  ana ", password: "x" });
    assert.equal(user.username, "ana");
    assert.equal(user.alias, "");
    assert.equal(user.env, "");
    assert.equal(user.favorite, false);
    assert.match(user.id, /^[0-9a-f-]{36}$/);
  });

  it("descarta entornos desconocidos y conserva el id", () => {
    const user = normalizeUser({ id: "abc", username: "a", password: "b", env: "prod" });
    assert.equal(user.id, "abc");
    assert.equal(user.env, "");
  });
});

describe("findDuplicate", () => {
  const users = [u("Ana", { env: "des" }), u("Luis")];

  it("no distingue mayúsculas y tiene en cuenta el entorno", () => {
    assert.ok(findDuplicate(users, { username: "ana", env: "des" }));
    assert.equal(findDuplicate(users, { username: "ana", env: "pru" }), null);
  });

  it("ignora el usuario que se está editando", () => {
    assert.equal(findDuplicate(users, { username: "Luis", env: "" }, users[1].id), null);
  });
});

describe("mergeUsers", () => {
  it("añade nuevos, actualiza contraseñas y no duplica", () => {
    const existing = [u("ana"), u("luis", { alias: "admin" })];
    const result = mergeUsers(existing, [
      { username: "ANA", password: "nueva" },
      { username: "luis", password: "luis-pw" },
      { username: "eva", password: "e" },
    ]);
    assert.equal(result.added, 1);
    assert.equal(result.updated, 1);
    assert.deepEqual(
      result.users.map((x) => [x.username, x.password, x.alias]),
      [
        ["ana", "nueva", ""],
        ["luis", "luis-pw", "admin"],
        ["eva", "e", ""],
      ],
    );
    assert.equal(existing[0].password, "ana-pw", "no modifica la lista original");
  });
});

describe("parseImport", () => {
  it("acepta el formato antiguo (lista)", () => {
    const { users } = parseImport('[{"username":"a","password":"b"}]');
    assert.equal(users.length, 1);
    assert.equal(users[0].env, "");
  });

  it("acepta el formato con cabecera", () => {
    const { users } = parseImport('{"format":"xlnetsUtils","schema":2,"users":[{"username":"a","password":"b"}]}');
    assert.equal(users[0].username, "a");
  });

  it("detecta ficheros cifrados", () => {
    const parsed = parseImport('{"format":"xlnetsUtils","encrypted":{"salt":"x","iv":"y","data":"z"}}');
    assert.deepEqual(parsed, { encrypted: { salt: "x", iv: "y", data: "z" } });
  });

  it("rechaza JSON inválido, formato y estructura incorrectos", () => {
    assert.throws(() => parseImport("{"), /invalid-json/);
    assert.throws(() => parseImport('{"a":1}'), /invalid-format/);
    assert.throws(() => parseImport('[{"username":"a"}]'), /invalid-structure/);
  });

  it("la exportación sin cifrar se puede volver a importar", () => {
    const exported = JSON.stringify(toExportList([u("ana", { env: "pru", alias: "x", favorite: true })]));
    const { users } = parseImport(exported);
    assert.deepEqual(
      users.map(({ username, env, alias, favorite }) => ({ username, env, alias, favorite })),
      [{ username: "ana", env: "pru", alias: "x", favorite: true }],
    );
  });
});

describe("visibleUsers", () => {
  const users = [
    u("ana", { env: "des" }),
    u("luis", { env: "pru", alias: "Administrador" }),
    u("eva"),
    u("ion", { favorite: true }),
  ];

  it("filtra por entorno (los de todos los entornos siempre aparecen) y pone favoritos primero", () => {
    assert.deepEqual(
      visibleUsers(users, { env: "des" }).map((x) => x.username),
      ["ion", "ana", "eva"],
    );
  });

  it("busca en nombre y descripción", () => {
    assert.deepEqual(
      visibleUsers(users, { query: "admin" }).map((x) => x.username),
      ["luis"],
    );
  });
});

describe("moveUser", () => {
  const names = (list) => list.map((x) => x.username);
  const users = [u("a"), u("b"), u("c", { favorite: true })];

  it("mueve hacia abajo y hacia arriba", () => {
    assert.deepEqual(names(moveUser(users, users[0].id, users[1].id)), ["b", "a", "c"]);
    assert.deepEqual(names(moveUser(users, users[1].id, users[0].id)), ["b", "a", "c"]);
  });

  it("al soltar sobre un favorito pasa a ser favorito", () => {
    const moved = moveUser(users, users[0].id, users[2].id);
    assert.deepEqual(names(moved), ["b", "c", "a"]);
    assert.equal(moved.find((x) => x.username === "a").favorite, true);
  });
});
