import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";

it("cartões: parcelas, caixa, pagamentos concorrentes e isolamento", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { compraService } = await import("@/services/cartoes/compraService");
  const { despesaService } = await import("@/services/financeiro/despesaService");
  const { faturaService } = await import("@/services/cartoes/faturaService");
  const { cartaoService } = await import("@/services/cartoes/cartaoService");
  const { dashboardService } = await import("@/services/dashboard/dashboardService");
  const { calcularSaldoAtual } = await import("@/services/financeiro/saldoService");
  const user = await prisma.user.create({ data: { name: "Teste cartão", email: randomUUID() + "@example.test", passwordHash: "test-only" } });
  const outro = await prisma.user.create({ data: { name: "Outro", email: randomUUID() + "@example.test", passwordHash: "test-only" } });
  try {
    const cartao = await prisma.cartao.create({ data: { userId: user.id, nome: "Teste", limite: 2000, diaFechamento: 28, diaVencimento: 5 } });
    await prisma.receita.create({ data: { userId: user.id, descricao: "Saldo", valor: 1000, data: new Date("2020-01-01") } });
    for (const formaPagamento of ["PIX", "DEBITO", "DINHEIRO"] as const) {
      const [d] = await despesaService.criar(user.id, { descricao: "Despesa", valor: 10, data: new Date("2020-01-01"), formaPagamento, recorrente: false });
      assert.equal((await prisma.despesa.findUniqueOrThrow({ where: { id: d.id } })).formaPagamento, formaPagamento);
    }
    const compras = await despesaService.criar(user.id, { descricao: "Compra teste", valor: 100, data: new Date("2026-01-31"), formaPagamento: "CREDITO", cartaoId: cartao.id, totalParcelas: 3, recorrente: false });
    assert.deepEqual(compras.map(c => c.valor), [33.33, 33.33, 33.34]);
    const faturas = await prisma.fatura.findMany({ where: { cartaoId: cartao.id }, orderBy: { mesReferencia: "asc" } });
    assert.deepEqual(faturas.map(f => f.mesReferencia), [2, 3, 4]);
    assert.equal(await calcularSaldoAtual(user.id), 970);
    assert.equal((await cartaoService.buscarPorId(cartao.id, user.id)).limiteUsado, 100);
    const lista = await despesaService.listar(user.id, {}, { page: 1, pageSize: 20 });
    assert.equal(lista.total, 6);
    assert.equal(lista.itens.filter(i => i.formaPagamento === "CREDITO").length, 3);
    assert.equal((await despesaService.listar(outro.id, {}, { page: 1, pageSize: 20 })).total, 0);
    await assert.rejects(faturaService.pagar(faturas[0].id, outro.id, { valor: 1 }), /não encontrada/);
    await assert.rejects(compraService.criar(outro.id, { descricao: "Invasão", cartaoId: cartao.id, valor: 1, data: new Date() }), /não encontrado/);
    const antes = await dashboardService.getIndicadores(user.id);
    const chave = randomUUID();
    await Promise.all([faturaService.pagar(faturas[0].id, user.id, { valor: 10, chave }), faturaService.pagar(faturas[0].id, user.id, { valor: 10, chave })]);
    assert.equal(await prisma.pagamentoFatura.count({ where: { faturaId: faturas[0].id } }), 1);
    assert.equal((await dashboardService.getIndicadores(user.id)).saldoAtual, antes.saldoAtual - 10);
    assert.equal((await dashboardService.getIndicadores(user.id)).despesasMes, antes.despesasMes);
    await assert.rejects(faturaService.pagar(faturas[0].id, user.id, { valor: 11, chave }), /Identificador/);
    await assert.rejects(faturaService.pagar(faturas[0].id, user.id, { valor: 23.34 }), /maior/);
    await assert.rejects(faturaService.pagar(faturas[0].id, user.id, { valor: 0.001 }));
    await Promise.all([faturaService.pagar(faturas[0].id, user.id, { valor: 3 }), faturaService.pagar(faturas[0].id, user.id, { valor: 20 })]);
    assert.equal((await prisma.fatura.findUniqueOrThrow({ where: { id: faturas[0].id } })).status, "PAGA_PARCIAL");
    await faturaService.pagar(faturas[0].id, user.id, { valor: 0.33 });
    assert.equal((await prisma.fatura.findUniqueOrThrow({ where: { id: faturas[0].id } })).status, "PAGA");
    assert.equal(await calcularSaldoAtual(user.id), 936.67);
    await assert.rejects(compraService.excluir(compras[0].id, user.id), /pagamentos/);
    await assert.rejects(cartaoService.excluir(cartao.id, user.id), /pagamentos/);
    const importadas = await compraService.criar(user.id, { cartaoId: cartao.id, descricao: "Parcelas antigas restantes", valor: 200.01, data: new Date(), primeiraFatura: "2027-12", totalParcelas: 2 });
    const futuro = await prisma.fatura.findMany({ where: { compras: { some: { id: { in: importadas.map(c => c.id) } } } }, orderBy: { dataFechamento: "asc" } });
    assert.deepEqual(futuro.map(f => [f.anoReferencia, f.mesReferencia]), [[2027, 12], [2028, 1]]);
    await faturaService.pagar(futuro[0].id, user.id, { valor: 1 });
    assert.equal((await prisma.fatura.findUniqueOrThrow({ where: { id: futuro[0].id } })).status, "ABERTA");
    await compraService.criar(user.id, { cartaoId: cartao.id, descricao: "Mais compra", valor: 1, data: new Date(), primeiraFatura: "2027-12" });
    assert.equal(await calcularSaldoAtual(user.id), 935.67);
    await compraService.excluir(importadas[1].id, user.id);
    assert.equal((await cartaoService.buscarPorId(cartao.id, user.id)).limiteUsado, 166.67);
    await assert.rejects(compraService.criar(user.id, { cartaoId: cartao.id, descricao: "Inválido", valor: 0.01, data: new Date(), totalParcelas: 3 }));
  } finally {
    await prisma.pagamentoFatura.deleteMany({ where: { fatura: { cartao: { userId: user.id } } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: [user.id, outro.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, outro.id] } } });
    await prisma.$disconnect();
  }
});
