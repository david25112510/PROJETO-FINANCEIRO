import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rateLimiter, RateLimiter } from "@/lib/rateLimit";

it("limita cardinalidade sem remover buckets ativos e descarta expirados", () => {
  let now = 0;
  const limiter = new RateLimiter(2, () => now);
  assert.equal(limiter.tentar("a", 1, 100).permitido, true);
  assert.equal(limiter.tentar("b", 1, 100).permitido, true);
  assert.equal(limiter.tentar("c", 1, 100).permitido, false);
  assert.equal(limiter.tentar("a", 1, 100).permitido, false);
  now = 101;
  assert.equal(limiter.tentar("c", 1, 100).permitido, true);
  assert.equal(limiter.tamanho, 1);
});

describe("rateLimiter", () => {
  it("permite até o limite e bloqueia a partir daí, dentro da janela", () => {
    const chave = `teste-${Math.random()}`;

    for (let i = 0; i < 3; i++) {
      const resultado = rateLimiter.tentar(chave, 3, 60_000);
      assert.equal(resultado.permitido, true);
    }

    const excedente = rateLimiter.tentar(chave, 3, 60_000);
    assert.equal(excedente.permitido, false);
    assert.equal(excedente.restantes, 0);
  });

  it("chaves diferentes não interferem entre si", () => {
    const chaveA = `a-${Math.random()}`;
    const chaveB = `b-${Math.random()}`;

    rateLimiter.tentar(chaveA, 1, 60_000);
    const resultadoB = rateLimiter.tentar(chaveB, 1, 60_000);

    assert.equal(resultadoB.permitido, true);
  });

  it("reiniciar() libera a chave imediatamente", () => {
    const chave = `reset-${Math.random()}`;
    rateLimiter.tentar(chave, 1, 60_000);
    assert.equal(rateLimiter.tentar(chave, 1, 60_000).permitido, false);

    rateLimiter.reiniciar(chave);
    assert.equal(rateLimiter.tentar(chave, 1, 60_000).permitido, true);
  });
});
