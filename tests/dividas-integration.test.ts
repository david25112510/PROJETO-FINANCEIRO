import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";

it("dívidas: histórico, isolamento, concorrência, centavos e invalidação do dashboard", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { dividaService } = await import("@/services/dividas/dividaService");
  const { dashboardService } = await import("@/services/dashboard/dashboardService");
  const user = await prisma.user.create({ data: { name: "Teste dívida", email: `${randomUUID()}@example.test`, passwordHash: "test-only" } });
  const outro = await prisma.user.create({ data: { name: "Outro", email: `${randomUUID()}@example.test`, passwordHash: "test-only" } });
  try {
    const d = await dividaService.criar(user.id, { descricao: "Teste", valorOriginal: 100, valorAtual: 100, taxaJurosMensal: 0, dataContratacao: new Date() });
    assert.equal(d.historico.length, 1);
    assert.equal((await dashboardService.getIndicadores(user.id)).saudeFinanceira.dividas.atual, 100);
    assert.equal((await dividaService.listar(outro.id)).length, 0);
    await assert.rejects(dividaService.atualizar(d.id, outro.id, { valorAtual: 0 }), /não encontrada/);
    await Promise.all([dividaService.quitar(d.id, user.id, { valor: 10 }), dividaService.quitar(d.id, user.id, { valor: 20 })]);
    let atual = await dividaService.buscarPorId(d.id, user.id);
    assert.equal(atual.valorAtual, 70);
    assert.equal(atual.historico.length, 3);
    assert.equal((await dashboardService.getIndicadores(user.id)).saudeFinanceira.dividas.atual, 70);
    await assert.rejects(dividaService.atualizar(d.id, user.id, { valorAtual: 60, saldoEsperado: 100 }), /saldo mudou/);
    await assert.rejects(dividaService.atualizar(d.id, user.id, { valorAtual: -1 }));
    await assert.rejects(dividaService.atualizar(d.id, user.id, { valorAtual: 1.001 }));
    await dividaService.atualizar(d.id, user.id, { valorAtual: 120, saldoEsperado: 70, motivoAtualizacao: "Juros" });
    atual = await dividaService.atualizar(d.id, user.id, { valorAtual: 0 });
    assert.equal(atual.status, "QUITADA");
    atual = await dividaService.atualizar(d.id, user.id, { valorAtual: 0.02 });
    assert.equal(atual.status, "ATIVA");
    assert.equal(atual.dataQuitacao, null);
    atual = await dividaService.quitar(d.id, user.id, { valor: 0.01 });
    assert.equal(atual.valorAtual, 0.01);
    assert.equal(atual.status, "ATIVA");
    await assert.rejects(dividaService.quitar(d.id, user.id, { valor: 0.02 }), /maior/);
    atual = await dividaService.quitar(d.id, user.id, {});
    assert.equal(atual.valorAtual, 0);
    assert.equal(atual.status, "QUITADA");
    assert.equal(await prisma.despesa.count({ where: { userId: user.id } }), 0);
    assert.equal(await prisma.auditLog.count({ where: { userId: user.id, entityId: d.id } }), 8);
    const saldoZero = await dividaService.criar(user.id, { descricao: "Já quitada", valorOriginal: 20, valorAtual: 0, taxaJurosMensal: 0, dataContratacao: new Date() });
    assert.equal(saldoZero.status, "QUITADA");
  } finally {
    await prisma.auditLog.deleteMany({ where: { userId: { in: [user.id, outro.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, outro.id] } } });
    await prisma.$disconnect();
  }
});
