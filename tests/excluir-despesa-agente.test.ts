import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Regressão estática (sem banco): garante que o DELETE de despesa por id
// aceita o token pessoal do agente, que GET/PATCH continuam só com sessão
// e que o serviço restringe a exclusão ao dono, com audit log.
describe("exclusão de despesa pelo agente", () => {
  it("DELETE /despesas/[id] aceita token pessoal (getCurrentUserOrApiToken)", () => {
    const rota = readFileSync("app/api/v1/despesas/[id]/route.ts", "utf8");
    const del = rota.slice(rota.indexOf("export const DELETE"));
    assert.match(del, /getCurrentUserOrApiToken\(\)/);
    assert.match(del, /despesaService\.excluir\(id, user\.id/);
  });

  it("GET/PATCH da despesa continuam só com sessão", () => {
    const rota = readFileSync("app/api/v1/despesas/[id]/route.ts", "utf8");
    const antesDoDelete = rota.slice(0, rota.indexOf("export const DELETE"));
    assert.doesNotMatch(antesDoDelete, /getCurrentUserOrApiToken\(\)/);
    assert.match(antesDoDelete, /getCurrentUser\(\)/);
  });

  it("serviço só exclui despesa do próprio usuário e grava audit log", () => {
    const servico = readFileSync("services/financeiro/despesaService.ts", "utf8");
    const excluir = servico.slice(servico.indexOf("async excluir"));
    assert.match(excluir, /despesaRepository\.findById\(id, userId\)/);
    assert.match(excluir, /NotFoundError\("Despesa não encontrada\."\)/);
    assert.match(excluir, /despesaRepository\.delete\(id, userId\)/);
    assert.match(excluir, /action: "DELETE"/);
  });
});
