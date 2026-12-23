import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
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

  it("serviço só exclui despesa do próprio usuário e grava audit log", { skip: !process.env.TEST_DATABASE_URL }, async () => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
    process.env.DATABASE_URL = url.toString();
    const { prisma } = await import("@/lib/prisma");
    const { despesaService } = await import("@/services/financeiro/despesaService");
    const user = await prisma.user.create({ data: { name: "Teste exclusão", email: randomUUID()+"@example.test", passwordHash: "test" } });
    try {
      const despesa = await prisma.despesa.create({ data: { userId: user.id, descricao: "Teste", valor: 10, data: new Date() } });
      await assert.rejects(despesaService.excluir(despesa.id, "outro"), /não encontrada/);
      assert.ok(await prisma.despesa.findUnique({ where: { id: despesa.id } }));
      assert.equal(await prisma.auditLog.count({ where: { entityId: despesa.id, action: "DELETE" } }), 0);
      await despesaService.excluir(despesa.id, user.id);
      assert.equal(await prisma.despesa.findUnique({ where: { id: despesa.id } }), null);
      assert.equal(await prisma.auditLog.count({ where: { userId: user.id, entityId: despesa.id, action: "DELETE" } }), 1);
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
      await prisma.$disconnect();
    }
  });
});
