import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Regressão estática (sem banco): garante que o POST de categorias aceita o
// token pessoal do agente e que editar/excluir continua só com sessão.
describe("criação de categoria pelo agente", () => {
  it("POST /categorias aceita token pessoal (getCurrentUserOrApiToken)", () => {
    const rota = readFileSync("app/api/v1/categorias/route.ts", "utf8");
    const post = rota.slice(rota.indexOf("export const POST"));
    assert.match(post, /getCurrentUserOrApiToken\(\)/);
    assert.doesNotMatch(rota, /(?<!OrApiToken)getCurrentUser\(\)/);
  });

  it("editar/excluir categoria continua só com sessão", () => {
    const rotaId = readFileSync("app/api/v1/categorias/[id]/route.ts", "utf8");
    assert.doesNotMatch(rotaId, /getCurrentUserOrApiToken/);
  });

  it("serviço valida nome/tipo/cor e rejeita duplicada com 409 claro", () => {
    const servico = readFileSync("services/financeiro/categoriaService.ts", "utf8");
    assert.match(servico, /criarCategoriaSchema/);
    assert.match(servico, /z\.enum\(\["RECEITA", "DESPESA"\]\)/);
    assert.match(servico, /CATEGORIA_DUPLICADA/);
  });
});
