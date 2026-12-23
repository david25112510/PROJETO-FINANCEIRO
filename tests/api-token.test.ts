import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  apiTokenConfere,
  formatoApiTokenValido,
  gerarApiToken,
  hashApiToken,
  prefixoApiToken,
} from "@/services/auth/apiTokenCrypto";

describe("apiTokenService (funções puras)", () => {
  it("gera token com prefixo fops_ e entropia suficiente, único a cada vez", () => {
    const a = gerarApiToken();
    const b = gerarApiToken();
    assert.ok(a.startsWith("fops_"));
    assert.ok(a.length >= "fops_".length + 43); // 32 bytes em base64url
    assert.notEqual(a, b);
    assert.equal(formatoApiTokenValido(a), true);
  });

  it("hash é SHA-256 hex determinístico e não expõe o token", () => {
    const token = gerarApiToken();
    const hash = hashApiToken(token);
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.equal(hash, hashApiToken(token));
    assert.ok(!hash.includes(token));
    assert.notEqual(hash, hashApiToken(gerarApiToken()));
  });

  it("prefixo identifica sem revelar o token inteiro", () => {
    const token = gerarApiToken();
    const prefixo = prefixoApiToken(token);
    assert.ok(token.startsWith(prefixo));
    assert.ok(prefixo.length < token.length / 2);
  });

  it("rejeita formatos inválidos", () => {
    assert.equal(formatoApiTokenValido(""), false);
    assert.equal(formatoApiTokenValido("fops_curto"), false);
    assert.equal(formatoApiTokenValido("outro_" + "a".repeat(43)), false);
  });

  it("valida token correto e não revogado", () => {
    const token = gerarApiToken();
    const registro = { tokenHash: hashApiToken(token), revogadoEm: null };
    assert.equal(apiTokenConfere(token, registro), true);
  });

  it("rejeita token revogado, inexistente ou diferente", () => {
    const token = gerarApiToken();
    const registro = { tokenHash: hashApiToken(token), revogadoEm: null };
    assert.equal(apiTokenConfere(token, { ...registro, revogadoEm: new Date() }), false);
    assert.equal(apiTokenConfere(token, null), false);
    assert.equal(apiTokenConfere(gerarApiToken(), registro), false);
    assert.equal(apiTokenConfere("fops_curto", registro), false);
  });
});
