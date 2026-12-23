import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";

it("dashboard preserva meses, centavos, caixa e atualizações de outras instâncias", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { dashboardService } = await import("@/services/dashboard/dashboardService");
  const { cartaoService } = await import("@/services/cartoes/cartaoService");
  const { dataHojeBrasil } = await import("@/services/financeiro/saldoService");
  const { cache } = await import("@/lib/cache");
  const user = await prisma.user.create({ data: { email: `perf-${randomUUID()}@test.local`, name: "Teste", passwordHash: "test" } });
  try {
    const hoje = dataHojeBrasil();
    const anterior = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 1, 1));
    await prisma.receita.createMany({ data: [
      { userId: user.id, descricao: "Atual", valor: 1000.01, data: hoje },
      { userId: user.id, descricao: "Anterior", valor: 500, data: anterior },
    ] });
    await prisma.despesa.createMany({ data: [
      { userId: user.id, descricao: "Atual", valor: 100.01, data: hoje },
      { userId: user.id, descricao: "Anterior", valor: 100, data: anterior },
    ] });
    const cartao = await prisma.cartao.create({ data: { userId: user.id, nome: "Cartão", limite: 5000, diaFechamento: 20, diaVencimento: 25 } });
    await prisma.cartao.create({ data: { userId: user.id, nome: "Vazio", limite: 1000, diaFechamento: 20, diaVencimento: 25 } });
    const fatura = await prisma.fatura.create({ data: { cartaoId: cartao.id, mesReferencia: hoje.getUTCMonth() + 1, anoReferencia: hoje.getUTCFullYear(), dataFechamento: hoje, dataVencimento: hoje, valorPago: 30.01 } });
    await prisma.compra.create({ data: { userId: user.id, cartaoId: cartao.id, faturaId: fatura.id, descricao: "Compra", valor: 50.02, data: hoje } });
    const painel = await dashboardService.getIndicadores(user.id);
    assert.equal(painel.receitasMes, 1000.01);
    assert.equal(painel.despesasMes, 150.03);
    assert.equal(painel.saldoMes, 849.98);
    assert.equal(painel.saldoAtual, 1269.99);
    assert.equal(painel.saudeFinanceira.meses[4].saldo, 400);
    const novamente = await dashboardService.getIndicadores(user.id);
    assert.deepEqual(novamente.saudeFinanceira, painel.saudeFinanceira);
    // A direct write simulates another instance, without local invalidation.
    await prisma.receita.create({ data: { userId: user.id, descricao: "Outra instância", valor: 20, data: hoje } });
    const fresco = await dashboardService.getIndicadores(user.id);
    assert.equal(fresco.receitasMes, 1020.01);
    assert.equal(fresco.saldoMes, 869.98);
    await prisma.fatura.update({ where: { id: fatura.id }, data: { valorPago: 40.01 } });
    assert.equal((await dashboardService.getIndicadores(user.id)).saldoAtual, 1279.99);
    const cartoes = await cartaoService.listar(user.id);
    assert.equal(cartoes.find(c => c.id === cartao.id)?.limiteUsado, 10.01);
    assert.equal(cartoes.find(c => c.nome === "Vazio")?.limiteUsado, 0);
    assert.deepEqual(await cartaoService.listar("outro"), []);
    assert.equal((await dashboardService.getIndicadores("outro")).saldoAtual, 0);
  } finally {
    cache.invalidatePrefix(`dashboard:${user.id}`);
    cache.invalidatePrefix("dashboard:outro");
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
